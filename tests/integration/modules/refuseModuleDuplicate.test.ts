import type { ApiFixture } from '@ApiFixture';
import type { ModuleSnapshot, SeededModuleTree } from '@data/types';
import type { CreateTokenBody } from '@schemas/workspace.types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { randomUUID } from 'node:crypto';
import { MODULE_DUPLICATE_PROJECT, TAKEN_NAME_ROWS } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { ModuleTreeSteps } from '@steps/ModuleTreeSteps';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-3318: Refuse a duplicate of a Module', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let trees: ModuleTreeSteps;
  let member: TestLifecycleSession;
  let foreign: TestLifecycleSession;
  let viewer: ApiFixture;
  let memberToken: ApiFixture;
  let viewerToken: ApiFixture;
  let readOnlyToken: ApiFixture;
  let otherWorkspaceToken: ApiFixture;
  let unboundViewerToken: ApiFixture;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    trees = new ModuleTreeSteps();
    member = await steps.openMemberArena({ projectName: MODULE_DUPLICATE_PROJECT });
    foreign = await steps.openForeignArena();
    const { workspaceId } = member.arena;
    viewer = await steps.openScopedSession({ role: 'viewer', workspaceId });
    const write: { scopes: CreateTokenBody['scopes'] } = { scopes: ['atc:read', 'atc:write'] };
    memberToken = await fixtureSteps.mintBearer({ owner: member.api, workspaceId, ...write, name: DataFactory.createPatName() });
    viewerToken = await fixtureSteps.mintBearer({ owner: viewer, workspaceId, ...write, name: DataFactory.createPatName() });
    readOnlyToken = await fixtureSteps.mintBearer({ owner: member.api, workspaceId, scopes: ['atc:read'], name: DataFactory.createPatName() });
    otherWorkspaceToken = await fixtureSteps.mintBearer({ owner: member.api, workspaceId: foreign.arena.workspaceId, ...write, name: DataFactory.createPatName() });
    unboundViewerToken = await fixtureSteps.mintBearer({ owner: viewer, workspaceId: null, ...write, name: DataFactory.createPatName() });
  });

  test.afterAll(async () => {
    const errors: unknown[] = [];
    for (const dispose of [async () => trees?.teardown(), async () => fixtureSteps?.teardown(), async () => steps?.release()]) {
      try {
        await dispose();
      }
      catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) {
      throw new AggregateError(errors, `afterAll failed: ${errors.length} teardown error(s)`);
    }
  });

  const snapshotStore = async (args: { api: ApiFixture, tree: SeededModuleTree }): Promise<ModuleSnapshot> =>
    trees.snapshot({ api: args.api, projectId: args.tree.projectId, rootId: args.tree.storeId, atcQuery: args.tree.searchToken });

  const expectNothingAdded = async (args: { api: ApiFixture, tree: SeededModuleTree, before: ModuleSnapshot }): Promise<void> => {
    const { api, tree, before } = args;
    expect(await snapshotStore({ api, tree }), 'no Module, User Story, AC or ATC is added').toEqual(before);
    const activity = await trees.readActivitySinceSeed({ api, tree });
    const createdAtcs = activity.filter(item => item.action === 'atc.created').filter(item => item.payload.title?.includes(tree.searchToken));
    expect(createdAtcs.map(item => item.item.entity_id).sort(), 'only the ATCs of the source were logged').toEqual(tree.atcIds.toSorted());
    const entries = activity.filter(item => item.action === 'module.duplicated').filter(item => item.payload.source_module_id === tree.source.id);
    expect(entries, 'no activity entry is added').toEqual([]);
  };

  const seedBilling = async (): Promise<{ tree: SeededModuleTree, holderId: string }> => {
    const { api, arena } = member;
    const tree = await trees.seedCheckoutTree({ api, arena, name: 'Billing' });
    return { tree, holderId: await trees.createChild({ api, arena, parentId: tree.storeId, name: 'Billing (copy)' }) };
  };

  let activePair: ReturnType<typeof seedBilling> | undefined;
  const readActivePair = async () => activePair ??= seedBilling();

  let refusedSource: Promise<SeededModuleTree> | undefined;
  const readRefusedSource = async () => refusedSource ??= trees.seedCheckoutTree(member);

  for (const { label, holder, newName } of TAKEN_NAME_ROWS) {
    test(
      `BK-3650: should refuse ${label} when the sibling that has it is ${holder}`,
      { tag: ['@high', '@regression'] },
      async () => {
        const { api } = member;
        const { tree, holderId } = await (holder === 'active' ? readActivePair() : seedBilling());
        if (holder === 'archived') {
          await api.structure.archiveModule(holderId);
        }
        const before = await snapshotStore({ api, tree });

        await memberToken.modules.refuseTakenName({
          moduleId: tree.source.id,
          newName,
          archivedHolder: holder === 'archived' ? { id: holderId, name: 'Billing (copy)' } : undefined,
        });

        await expectNothingAdded({ api, tree, before });
      },
    );
  }

  const callers = [
    { caller: 'a signed-in viewer', pick: () => viewer, reason: 'forbidden_role' },
    { caller: 'a viewer token with atc:write', pick: () => viewerToken, reason: 'forbidden_role' },
    { caller: 'a member token with atc:read only', pick: () => readOnlyToken, reason: 'missing_capability' },
    { caller: 'a member token bound to another workspace', pick: () => otherWorkspaceToken, reason: 'token_workspace_mismatch' },
  ] as const;

  for (const { caller, pick, reason } of callers) {
    test(
      `BK-3661: should refuse with 403 when the caller is ${caller}`,
      { tag: ['@high', '@regression'] },
      async () => {
        const { api } = member;
        const tree = await readRefusedSource();
        const before = await snapshotStore({ api, tree });

        await pick().modules.refuseDuplicateToCaller({ moduleId: tree.source.id, reason });

        await expectNothingAdded({ api, tree, before });
      },
    );
  }

  const outsiders = [
    { caller: 'a signed-in person of another workspace', pick: () => viewer },
    { caller: 'a token with atc:write of a person of another workspace', pick: () => unboundViewerToken },
  ];

  for (const { caller, pick } of outsiders) {
    test(
      `BK-3659: should answer 404 when the caller is ${caller}`,
      { tag: ['@high', '@regression'] },
      async () => {
        const { api } = foreign;
        const tree = await trees.seedCheckoutTree(foreign);
        const before = await snapshotStore({ api, tree });

        await pick().modules.hideModuleFromNonMember({ moduleId: tree.source.id, unknownId: randomUUID() });

        await expectNothingAdded({ api, tree, before });
      },
    );
  }
});
