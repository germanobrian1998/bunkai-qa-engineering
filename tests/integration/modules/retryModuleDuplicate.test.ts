import type { ApiFixture } from '@ApiFixture';
import type { SeededModuleTree } from '@data/types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { MODULE_DUPLICATE_PROJECT } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { ModuleTreeSteps } from '@steps/ModuleTreeSteps';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-3318: Retry a duplicate of a Module', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let trees: ModuleTreeSteps;
  let member: TestLifecycleSession;
  let memberToken: ApiFixture;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    trees = new ModuleTreeSteps();
    member = await steps.openMemberArena({ projectName: MODULE_DUPLICATE_PROJECT });
    memberToken = await fixtureSteps.mintBearer({
      owner: member.api,
      workspaceId: member.arena.workspaceId,
      scopes: ['atc:read', 'atc:write'],
      name: DataFactory.createPatName(),
    });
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

  const snapshotStore = async (tree: SeededModuleTree) => trees.snapshot({ api: member.api, projectId: tree.projectId, rootId: tree.storeId, atcQuery: tree.searchToken });

  const keys = [
    { length: 8, sent: 'no new_name', newName: undefined, siblings: ['Billing', 'Billing (copy)'] },
    { length: 128, sent: 'new_name "Refunds"', newName: 'Refunds', siblings: ['Billing', 'Refunds'] },
  ];

  for (const { length, sent, newName, siblings } of keys) {
    test(
      `BK-3671: should return the first result without a second copy when the request with ${sent} is repeated with its key of ${length} characters`,
      { tag: ['@high', '@regression'] },
      async () => {
        const tree = await trees.seedCheckoutTree({ ...member, name: 'Billing' });
        const request = { moduleId: tree.source.id, newName, idempotencyKey: DataFactory.createKeyOfLength(length) };
        const [, first] = await memberToken.modules.acceptDuplicate(request);
        const before = await snapshotStore(tree);

        await memberToken.modules.replayDuplicateUnderSameKey({ request, first });

        const after = await snapshotStore(tree);
        expect(after.modules.filter(module => module.parent_module_id === tree.storeId).map(module => module.name).sort(), 'only one copy exists next to the source').toEqual(siblings);
        expect(after, 'the retry adds nothing').toEqual(before);
      },
    );
  }

  const acceptFirstRequest = async () => {
    const { api, arena } = member;
    const tree = await trees.seedCheckoutTree({ api, arena, name: 'Billing' });
    const otherId = await trees.createChild({ api, arena, parentId: tree.storeId, name: 'Shipping' });
    const idempotencyKey = DataFactory.createKeyOfLength(32);
    const [, first] = await memberToken.modules.acceptDuplicate({ moduleId: tree.source.id, idempotencyKey });
    return { tree, otherId, idempotencyKey, firstCopyId: first.module.id };
  };

  let firstRequest: ReturnType<typeof acceptFirstRequest> | undefined;
  const readFirstRequest = async () => firstRequest ??= acceptFirstRequest();

  const payloads = [
    { sent: 'a new_name for the same Module', build: ({ sourceId }: { sourceId: string }) => ({ moduleId: sourceId, newName: 'Refunds' }) },
    { sent: 'another Module and no new_name', build: ({ otherId }: { otherId: string }) => ({ moduleId: otherId }) },
  ];

  for (const { sent, build } of payloads) {
    test(
      `BK-3672: should answer 409 when the key is reused with ${sent}`,
      { tag: ['@high', '@regression'] },
      async () => {
        const { tree, otherId, idempotencyKey, firstCopyId } = await readFirstRequest();
        const before = await snapshotStore(tree);

        await memberToken.modules.refuseKeyWithOtherPayload({ ...build({ sourceId: tree.source.id, otherId }), idempotencyKey });

        const after = await snapshotStore(tree);
        expect(after.modules.filter(module => module.parent_module_id === tree.storeId).map(module => module.name).sort(), 'only the first copy exists').toEqual(['Billing', 'Billing (copy)', 'Shipping']);
        expect(after, 'the refused request adds nothing').toEqual(before);
        const activity = await trees.readActivitySinceSeed({ api: member.api, tree });
        const entries = activity
          .filter(item => item.action === 'module.duplicated')
          .filter(item => item.payload.source_module_id === tree.source.id || item.payload.source_module_id === otherId);
        expect(entries.map(item => [item.payload.source_module_id, item.item.entity_id]), 'the only entry is the one of the first request').toEqual([[tree.source.id, firstCopyId]]);
      },
    );
  }
});
