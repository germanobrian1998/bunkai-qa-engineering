import type { ModuleWithBug } from '@steps/CommandPaletteSteps';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { CommandPaletteSteps } from '@steps/CommandPaletteSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { test } from '@TestFixture';
import { config } from '@variables';

test.describe('BK-2548: Command palette of a Viewer', () => {
  test.use({ storageState: config.auth.roleStatePath('viewer') });

  let steps: TestLifecycleSteps;
  let palette: CommandPaletteSteps;
  let member: TestLifecycleSession;
  let seeded: { name: string, module: ModuleWithBug };

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    palette = new CommandPaletteSteps();
    member = await steps.openMemberArena();
    seeded = await palette.seedUniqueModule(member);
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

  test(
    'BK-2861: should offer Show Bugs but no create action when a Viewer uses the command palette on a Project screen',
    { tag: ['@critical', '@regression'] },
    async ({ test: kata }) => {
      const { workspaceId, project } = member.arena;
      const { moduleId, bugId } = seeded.module;
      await kata.ui.palette.goto({ screen: 'workbench', slug: project.slug, workspaceId });

      await kata.ui.palette.showModuleBugsAsViewer({ moduleName: seeded.name, moduleId, slug: project.slug });

      await kata.ui.bugsList.expectOnlyModule({ moduleId, bugIds: [bugId] });
      await kata.ui.bugsList.expectReadOnly();
    },
  );
});
