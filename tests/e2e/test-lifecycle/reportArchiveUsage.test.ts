import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { ATC_USAGE_ROWS, FINISHED_RUN_MIX_ROWS } from '@data/constants';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';
import { config } from '@variables';

test.use({ storageState: config.auth.roleStatePath('member') });

test.describe('BK-596: report the usage and the Runs of an archived Test', () => {
  let steps: TestLifecycleSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
  });

  test.afterAll(async () => {
    const errors: unknown[] = [];
    try {
      await seeds?.teardown();
    }
    catch (error) {
      errors.push(error);
    }
    finally {
      try {
        await steps?.release();
      }
      catch (error) {
        errors.push(error);
      }
    }
    if (errors.length > 0) {
      throw new AggregateError(errors, `afterAll failed: ${errors.length} teardown error(s)`);
    }
  });

  for (const row of ATC_USAGE_ROWS) {
    test(
      `BK-2185: should leave an archived Test out of an ATC detail "used in" list and its count given the ATC is chained by it (${row.label})`,
      { tag: ['@low', '@regression'] },
      async ({ test: kata }) => {
        test.slow();
        const { api, arena } = member;
        const isolated = await seeds.seedIsolatedModule({ api, arena });
        const [atcId] = isolated.atcIds;
        const firstLive = await seeds.seedInState({ api, arena: isolated.arena, state: 'live' });
        const secondLive = await seeds.seedInState({ api, arena: isolated.arena, state: 'live' });
        const archivedSibling = await seeds.seedInState({ api, arena: isolated.arena, state: 'archived' });
        expect(archivedSibling.archived_at, 'precondition: the third Test is archived').not.toBeNull();
        expect(archivedSibling.atcs.map(chained => chained.id), 'precondition: the archived Test chains the ATC').toContain(atcId);
        const liveTitles = [firstLive.title, secondLive.title];

        const [, usage] = await api.atcs.readAtcUsage(atcId);
        expect(usage.count, 'the usage API counts the live chaining Tests').toBe(2);
        expect(usage.archived_count, 'the usage API counts the archived chaining Test apart').toBe(1);
        expect(usage.used_in.map(entry => entry.title).sort(), 'the usage API lists the live chaining Tests only').toEqual([...liveTitles].sort());

        if (row.state === 'archived') {
          await api.atcs.archiveAtc(atcId);
        }

        await kata.ui.atcDetail.expectUsageOfLiveTestsOnly({
          projectSlug: arena.project.slug,
          workspaceId: arena.workspaceId,
          atcId,
          state: row.state,
          liveTitles,
          archivedTitle: archivedSibling.title,
        });
      },
    );
  }

  for (const row of FINISHED_RUN_MIX_ROWS) {
    test(
      `BK-2187: should count finished Runs only in the archive dialog, matching the Run history, given a Run still running (${row.label})`,
      { tag: ['@low', '@regression'] },
      async ({ test: kata }) => {
        test.slow();
        const { api, arena } = member;
        const seed = await seeds.seedWithHistory({ api, arena, chainLength: 1, tags: [], finishedRuns: row.finished, plans: 0 });
        const environmentId = await seeds.ensureEnvironment({ api, projectId: arena.project.id });
        for (let started = 0; started < row.running; started++) {
          await seeds.startRunningRun({ api, testId: seed.id, environmentId });
        }

        const [, runs] = await api.runs.readWorkspaceRuns({
          workspaceId: arena.workspaceId,
          projectId: arena.project.id,
          testId: seed.id,
          since: seed.created_at,
        });
        expect(runs.rows.filter(run => run.status === 'running'), 'precondition: the Test has its running Runs').toHaveLength(row.running);
        expect(runs.rows, 'precondition: the Test has exactly the seeded Runs').toHaveLength(row.running + row.finished);

        await kata.ui.testDetail.goto({ projectSlug: arena.project.slug, testId: seed.id, workspaceId: arena.workspaceId });
        await kata.ui.testDetail.readRunCountInArchiveDialog({ expectedRuns: row.expectedRuns });

        const [, read] = await api.tests.getTest(seed.id);
        const [, history] = await api.tests.listRunHistory(seed.id);
        expect(read.test.run_count, 'the Test run_count counts the finished Runs only').toBe(row.expectedRuns);
        expect(history, 'the Run history lists the finished Runs only').toHaveLength(row.expectedRuns);
        expect(read.test.archived_at, 'the cancelled dialog left the Test live').toBeNull();

        await kata.ui.testDetail.open({ projectSlug: arena.project.slug, testId: seed.id, workspaceId: arena.workspaceId });
        if (row.expectedRuns === 0) {
          await kata.ui.testDetail.expectRunHistoryEmpty();
        }
        else {
          await kata.ui.testDetail.expectRunHistoryRows({ runIds: history.map(item => item.id), passed: row.expectedRuns, failed: 0, aborted: 0 });
        }
      },
    );
  }
});
