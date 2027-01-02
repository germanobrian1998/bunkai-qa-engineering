import type { SeededTest } from '@data/types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { CommandPaletteSteps } from '@steps/CommandPaletteSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';
import { config } from '@variables';

const ROWS = [
  { screen: 'workbench', label: 'the Project workbench', action: 'Create ATC', input: 'Enter, without arrows', page: 'atcs/new' },
  { screen: 'workbench', label: 'the Project workbench', action: 'Create Test', input: 'Arrow Down and Enter', page: 'tests/new' },
  { screen: 'workbench', label: 'the Project workbench', action: 'Create ATC', input: 'a mouse click', page: 'atcs/new' },
  { screen: 'bugs', label: 'the Bug Reports list', action: 'Create Test', input: 'a mouse click', page: 'tests/new' },
  { screen: 'atc', label: 'the open ATC', action: 'Create ATC', input: 'Enter, without arrows', page: 'atcs/new' },
  { screen: 'test', label: 'the open Test', action: 'Create Test', input: 'Arrow Down and Enter', page: 'tests/new' },
] as const;

test.describe('BK-2548: Create an ATC or a Test from the command palette', () => {
  test.use({ storageState: config.auth.roleStatePath('member') });

  let steps: TestLifecycleSteps;
  let seeds: TestSeedSteps;
  let palette: CommandPaletteSteps;
  let member: TestLifecycleSession;
  let seeded: SeededTest;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    seeds = new TestSeedSteps();
    palette = new CommandPaletteSteps();
    member = await steps.openMemberArena();
    seeded = await seeds.seedTest(member);
  });

  test.afterAll(async () => {
    const errors: unknown[] = [];
    for (const dispose of [async () => seeds?.teardown(), async () => steps?.release()]) {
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

  for (const { screen, label, action, input, page } of ROWS) {
    test(
      `BK-2847: should open the empty form of the current Project when a writer chooses a create action in the command palette (${label}, ${action}, ${input}, ${page})`,
      { tag: ['@high', '@regression'] },
      async ({ test: kata }) => {
        const { api, arena } = member;
        const { slug } = arena.project;
        const itemId = { workbench: undefined, bugs: undefined, atc: arena.atcId, test: seeded.id }[screen];
        await kata.ui.palette.goto({ screen, slug, workspaceId: arena.workspaceId, itemId });

        await kata.ui.palette.openCreateForm({ action, input, path: `/projects/${slug}/${page}` });

        const created = await palette.listCreatedSinceTest({ api, workspaceId: arena.workspaceId, testId: seeded.id });
        expect(created, 'the member created nothing after the seeded Test').toEqual([{ action: 'test.created', id: seeded.id }]);
      },
    );
  }
});
