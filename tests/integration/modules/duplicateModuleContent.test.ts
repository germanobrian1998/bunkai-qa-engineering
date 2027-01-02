import type { ApiFixture } from '@ApiFixture';
import type { ModuleSnapshot } from '@data/types';
import type { ActivityItemModuleDuplicated } from '@schemas/modules.types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { ARCHIVED_ITEM_ROWS, DESCRIBED_STORY, FULL_TREE_COUNTS, LEFT_OUT_COUNTS, LIGHT_TREE_COUNTS, MODULE_DUPLICATE_PROJECT, MODULE_DUPLICATE_SEEDS, STORY_ABOVE_COUNTS } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { ModuleTreeSteps } from '@steps/ModuleTreeSteps';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-3318: Duplicate the content of a Module', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let trees: ModuleTreeSteps;
  let member: TestLifecycleSession;
  let admin: ApiFixture;
  let owner: ApiFixture;
  let memberToken: ApiFixture;
  let adminToken: ApiFixture;
  let ownerToken: ApiFixture;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    trees = new ModuleTreeSteps();
    member = await steps.openMemberArena({ projectName: MODULE_DUPLICATE_PROJECT });
    const { workspaceId } = member.arena;
    admin = await steps.openScopedSession({ role: 'admin', workspaceId });
    owner = await steps.openScopedSession({ role: 'owner', workspaceId });
    const mint = async (session: ApiFixture) => fixtureSteps.mintBearer({ owner: session, workspaceId, scopes: ['atc:read', 'atc:write'], name: DataFactory.createPatName() });
    memberToken = await mint(member.api);
    adminToken = await mint(admin);
    ownerToken = await mint(owner);
  });

  test.afterAll(async () => {
    const errors: unknown[] = [];
    for (const dispose of [async () => seeds?.teardown(), async () => trees?.teardown(), async () => fixtureSteps?.teardown(), async () => steps?.release()]) {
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

  const readDescriptions = ({ stories, criteria }: ModuleSnapshot) => ({
    stories: stories.filter(story => story.description).map(story => [story.title, story.description]),
    criteria: criteria.filter(criterion => criterion.description).map(criterion => [criterion.title, criterion.description]),
  });

  const readDuplicateEntries = async (sourceId: string): Promise<ActivityItemModuleDuplicated[]> => {
    const [response, page] = await member.api.activity.listActivity(member.arena.workspaceId);
    expect(response.status()).toBe(200);
    return page.items.filter(item => item.action === 'module.duplicated').filter(item => item.payload.source_module_id === sourceId);
  };

  test(
    'BK-3624: should create a clean copy of the whole active tree when a member token duplicates a nested Module',
    { tag: ['@critical', '@regression'] },
    async () => {
      const { api, arena } = member;
      const tree = await trees.seedFullTree({ api, arena, seeds });
      const scope = { api, projectId: tree.projectId, rootId: tree.storeId, atcQuery: tree.searchToken };
      const sourceBefore = trees.scopeTo({ snapshot: await trees.snapshot(scope), moduleId: tree.source.id });
      expect(sourceBefore.atcs[0], 'precondition: the source ATC was edited and has a passed run').toMatchObject({ id: tree.atcIds[0], version: 2, status: 'pass' });
      expect(sourceBefore.stories[0], 'precondition: the source Story is ready and has a Jira key').toMatchObject({ id: tree.storyId, status: 'ready_to_test', external_id: expect.any(String) });
      const described = { stories: [[DESCRIBED_STORY.title, DESCRIBED_STORY.description]], criteria: [[DESCRIBED_STORY.criterion.title, DESCRIBED_STORY.criterion.description]] };
      expect(readDescriptions(sourceBefore), 'precondition: one source Story and its AC have a description').toEqual(described);

      const [, body] = await memberToken.modules.duplicateModuleSuccessfully({
        source: tree.source,
        expected: { name: 'Checkout (copy)', counts: FULL_TREE_COUNTS },
      });

      const after = await trees.snapshot(scope);
      const copy = trees.scopeTo({ snapshot: after, moduleId: body.module.id });
      const siblings = after.modules
        .filter(module => module.parent_module_id === tree.storeId)
        .sort((a, b) => a.position - b.position);
      expect(siblings.map(module => module.name), 'the copy is the last sibling').toEqual(['Checkout', 'Returns', 'Invoices', 'Checkout (copy)']);
      const [copyPosition] = siblings.filter(module => module.id === body.module.id).map(module => module.position);
      expect(copyPosition, 'after every other sibling').toBeGreaterThan(Math.max(...siblings.filter(module => module.id !== body.module.id).map(module => module.position)));
      expect(trees.scopeTo({ snapshot: after, moduleId: tree.source.id }), 'the source is unchanged').toEqual(sourceBefore);
      expect(trees.outline({ snapshot: copy, moduleId: body.module.id }), 'the copy has the same content in the same places').toEqual({
        ...trees.outline({ snapshot: sourceBefore, moduleId: tree.source.id }),
        name: 'Checkout (copy)',
      });
      expect(readDescriptions(copy), 'the descriptions are copied').toEqual(described);
      for (const story of copy.stories) {
        expect(story).toMatchObject({ status: 'draft', external_id: null, external_url: null });
      }
      for (const atc of copy.atcs) {
        expect(atc).toMatchObject({ version: 1, status: 'unrun' });
      }
      const idsOf = ({ modules, stories, criteria, atcs }: typeof copy) => [...modules, ...stories, ...criteria, ...atcs].map(item => item.id);
      const copiedIds = idsOf(copy);
      expect(new Set([...idsOf(sourceBefore), ...copiedIds]).size, 'every copied item has a new id').toBe(22);

      const [, activity] = await api.activity.listActivity(arena.workspaceId);
      const entries = activity.items.filter(item => item.item.entity_id !== null && copiedIds.includes(item.item.entity_id));
      expect(entries.map(entry => entry.action), 'one entry for the copy and none per copied item').toEqual(['module.duplicated']);
      expect(entries[0]).toMatchObject({ item: { entity_id: body.module.id }, payload: { name: 'Checkout (copy)', source_name: 'Checkout', source_module_id: tree.source.id } });
    },
  );

  const writers = [
    { caller: 'a signed-in member', pick: () => member.api },
    { caller: 'an admin token', pick: () => adminToken },
    { caller: 'a signed-in admin', pick: () => admin },
    { caller: 'an owner token', pick: () => ownerToken },
    { caller: 'a signed-in owner', pick: () => owner },
  ];

  for (const { caller, pick } of writers) {
    test(
      `BK-3624: should copy a nested Module, count its items and log one entry when the caller is ${caller}`,
      { tag: ['@critical', '@regression'] },
      async () => {
        const tree = await trees.seedCheckoutTree(member);

        const [, body] = await pick().modules.duplicateModuleSuccessfully({
          source: tree.source,
          expected: { name: 'Checkout (copy)', counts: LIGHT_TREE_COUNTS },
        });

        const entries = await readDuplicateEntries(tree.source.id);
        expect(entries.map(entry => entry.item.entity_id), 'one activity entry for the copy').toEqual([body.module.id]);
      },
    );
  }

  for (const { archived, label, counts, copied } of ARCHIVED_ITEM_ROWS) {
    test(
      `BK-3634: should leave archived items out when an active Module holds ${label}`,
      { tag: ['@high', '@regression'] },
      async () => {
        const { api } = member;
        const tree = await trees.seedWithArchived({ ...member, archived });

        const [, body] = await memberToken.modules.duplicateWithoutArchived({ moduleId: tree.source.id, counts });

        const copy = await trees.snapshot({ api, projectId: tree.projectId, rootId: body.module.id, atcQuery: tree.searchToken });
        expect(trees.contents({ snapshot: copy, searchToken: tree.searchToken }), 'the copy holds only the active items').toEqual(copied);
      },
    );
  }

  const places = [
    { where: 'in the parent Module', levels: 1 },
    { where: 'two levels above', levels: 2 },
  ] as const;

  for (const { where, levels } of places) {
    test(
      `BK-3638: should keep the original Story and ACs when the ATC belongs to a Story ${where}`,
      { tag: ['@critical', '@regression'] },
      async () => {
        const { api } = member;
        const tree = await trees.seedAtcUnderStoryAbove({ ...member, levels });
        const [, before] = await api.atcs.readAtc(tree.atcIds[0]);

        const [, body] = await memberToken.modules.duplicateKeepingStoryAbove({ moduleId: tree.source.id, counts: STORY_ABOVE_COUNTS });

        const copy = await trees.snapshot({ api, projectId: tree.projectId, rootId: body.module.id, atcQuery: tree.searchToken });
        expect(copy.atcs).toHaveLength(1);
        expect(copy.atcs[0].id).not.toBe(tree.atcIds[0]);
        expect(copy.atcs[0].user_story_id, 'the copied ATC keeps the original Story').toBe(tree.storyId);
        expect(copy.atcs[0].acceptance_criteria.map(criterion => criterion.id).sort(), 'and the original ACs').toEqual(tree.criterionIds.toSorted());
        const [, after] = await api.atcs.readAtc(tree.atcIds[0]);
        expect(after, 'the source ATC is unchanged').toEqual(before);
      },
    );
  }

  const unkept = [
    { state: 'is active in another Module outside the branch', module: 'jungla-bk3318-tc17-atc', leftOut: 'jungla-bk3318-tc17-stranded-atc', kept: 'jungla-bk3318-tc17-kept-atc' },
    { state: 'is archived', module: 'jungla-bk3318-tc18', leftOut: 'jungla-bk3318-tc18-archived-story-atc', kept: 'jungla-bk3318-tc18-kept-atc' },
  ];

  for (const { state, module, leftOut, kept } of unkept) {
    test(
      `BK-3639: should leave out and count the ATC when its Story ${state}`,
      { tag: ['@high', '@regression'] },
      async () => {
        const { api, arena } = member;
        const seeded = await trees.findSeededModule({ api, workspaceId: arena.workspaceId, name: module });
        const source = { api, projectId: seeded.projectId, rootId: seeded.id, atcQuery: MODULE_DUPLICATE_SEEDS.atcQuery };
        const before = await trees.snapshot(source);
        expect(before.atcs.map(atc => atc.title).sort(), 'fixture broken: the seeded ATCs are not in place').toEqual([kept, leftOut].sort());
        await trees.watchCopies({ api, workspaceId: arena.workspaceId, projectId: seeded.projectId, sourceId: seeded.id });

        const [, body] = await memberToken.modules.duplicateLeavingOutAtc({ moduleId: seeded.id, counts: LEFT_OUT_COUNTS });
        trees.adoptCopy({ sourceId: seeded.id, copyId: body.module.id });

        const copy = await trees.snapshot({ ...source, rootId: body.module.id });
        expect(copy.atcs.map(atc => atc.title), 'the copy holds only the other ATC').toEqual([kept]);
        expect(copy.stories.map(story => story.id), 'which is bound to the copied Story').toEqual([copy.atcs[0].user_story_id]);
        expect(await trees.snapshot(source), 'the source, with the ATC left out, is unchanged').toEqual(before);
      },
    );
  }
});
