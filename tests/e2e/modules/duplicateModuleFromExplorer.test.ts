import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { LIGHT_TREE_COPY, MODULE_DUPLICATE_PROJECT } from '@data/constants';
import { ModuleTreeSteps } from '@steps/ModuleTreeSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { expect, test } from '@TestFixture';
import { config } from '@variables';

const SCENARIOS = [
  { role: 'member', sibling: 'none', label: 'no copy yet', expectedName: 'Checkout (copy)' },
  { role: 'admin', sibling: 'none', label: 'no copy yet', expectedName: 'Checkout (copy)' },
  { role: 'owner', sibling: 'none', label: 'no copy yet', expectedName: 'Checkout (copy)' },
  { role: 'member', sibling: 'active', label: 'an active "Checkout (copy)"', expectedName: 'Checkout (copy 2)' },
  { role: 'member', sibling: 'archived', label: 'an archived "Checkout (copy)"', expectedName: 'Checkout (copy 2)' },
] as const;

test.describe('BK-3318: Duplicate a Module from the Explorer', () => {
  let steps: TestLifecycleSteps;
  let trees: ModuleTreeSteps;
  let member: TestLifecycleSession;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    trees = new ModuleTreeSteps();
    member = await steps.openMemberArena({ projectName: MODULE_DUPLICATE_PROJECT });
  });

  test.afterAll(async () => {
    const errors: unknown[] = [];
    for (const dispose of [async () => trees?.teardown(), async () => steps?.release()]) {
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

  for (const { role, sibling, label, expectedName } of SCENARIOS) {
    test.describe(`as ${role} with ${label}`, () => {
      test.use({ storageState: config.auth.roleStatePath(role) });

      test(
        `BK-3687: should close the dialog, report the counts and select "${expectedName}" when a signed-in ${role} duplicates a Module with ${label}`,
        { tag: ['@critical', '@regression'] },
        async ({ test: kata }) => {
          test.slow();
          const { api, arena } = member;
          const tree = await trees.seedCheckoutTree({ api, arena });
          if (sibling !== 'none') {
            const siblingId = await trees.createChild({ api, arena, parentId: tree.storeId, name: 'Checkout (copy)' });
            if (sibling === 'archived') {
              await api.structure.archiveModule(siblingId);
            }
          }

          const copyId = await kata.ui.explorer.duplicateFromMenu({
            slug: arena.project.slug,
            workspaceId: arena.workspaceId,
            moduleId: tree.source.id,
            expectedName,
            toast: `Created "${expectedName}" with 1 sub-module, 1 user story, 2 acceptance criteria and 2 ATCs.`,
          });

          const copy = await trees.snapshot({ api, projectId: tree.projectId, rootId: copyId, atcQuery: tree.searchToken });
          expect(trees.contents({ snapshot: copy, searchToken: tree.searchToken })).toEqual({ ...LIGHT_TREE_COPY, modules: [expectedName, 'Payment'] });
          await kata.ui.explorer.expectListedAfterReload({
            modules: copy.modules.map(({ id, name }) => ({ id, name })),
            storyIds: copy.stories.map(story => story.id),
          });
        },
      );
    });
  }
});
