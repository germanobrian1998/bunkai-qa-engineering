import type { ModuleWithBug } from '@steps/CommandPaletteSteps';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { MODULE_DUPLICATE_PROJECT } from '@data/constants';
import { CommandPaletteSteps } from '@steps/CommandPaletteSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { test } from '@TestFixture';
import { config } from '@variables';

const ROWS = [
  { origin: 'the workbench of the first Project', screen: 'workbench', target: 'first' },
  { origin: 'the workbench of the first Project', screen: 'workbench', target: 'second' },
  { origin: 'the Bug Reports list of the first Project filtered by status open', screen: 'open-bugs', target: 'first' },
] as const;

test.describe('BK-2548: Show the Bugs of a Module from the command palette', () => {
  test.use({ storageState: config.auth.roleStatePath('member') });

  let steps: TestLifecycleSteps;
  let palette: CommandPaletteSteps;
  let member: TestLifecycleSession;
  let modules: { name: string, first: ModuleWithBug, second: ModuleWithBug };

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    palette = new CommandPaletteSteps();
    member = await steps.openMemberArena();
    const { arena: second } = await steps.openMemberArena({ projectName: MODULE_DUPLICATE_PROJECT });
    modules = await palette.seedNamesakeModules({ api: member.api, first: member.arena, second });
  });

  test.afterAll(async () => {
    const errors: unknown[] = [];
    for (const dispose of [async () => palette?.teardown(), async () => steps?.release()]) {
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

  for (const { origin, screen, target } of ROWS) {
    test(
      `BK-2853: should open the Bug Reports list filtered only by that Module when Show Bugs is chosen in the command palette given two Projects with a Module of the same name (${origin}, the ${target} Project)`,
      { tag: ['@high', '@regression'] },
      async ({ test: kata }) => {
        const { workspaceId, project } = member.arena;
        await kata.ui.palette.goto({ screen, slug: project.slug, workspaceId });
        if (screen === 'open-bugs') {
          await kata.ui.bugsList.expectStatusFilter('open');
        }

        await kata.ui.palette.showModuleBugs({
          moduleName: modules.name,
          entries: [modules.first, modules.second],
          target: modules[target],
        });

        await kata.ui.bugsList.expectOnlyModule({ moduleId: modules[target].moduleId, bugIds: [modules[target].bugId] });
      },
    );
  }
});
