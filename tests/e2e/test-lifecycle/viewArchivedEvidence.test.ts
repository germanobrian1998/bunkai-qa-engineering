import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';
import { config } from '@variables';

test.use({ storageState: config.auth.roleStatePath('member') });

test.describe('BK-596: read the evidence of an archived Test', () => {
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

  test(
    'BK-2147: should render every step of a past Run and list all Runs in the Run history given an archived Test',
    { tag: ['@critical', '@regression'] },
    async ({ test: kata }) => {
      test.slow();
      const { api, arena } = member;
      const { test: seed, runs } = await seeds.seedRunHistory({ api, arena });
      await api.tests.archiveTest(seed.id);
      const [, archived] = await api.tests.getTest(seed.id);
      expect(archived.test.archived_at, 'precondition: the Test is archived').not.toBeNull();
      expect(archived.test.run_count, 'precondition: the Test has 2 finished Runs').toBe(2);
      const place = { projectSlug: arena.project.slug, workspaceId: arena.workspaceId };
      const [firstRun, secondRun] = runs;
      const failedSteps = (run: typeof firstRun): number => run.atcs.flatMap(chained => chained.steps).filter(recorded => recorded.status === 'failed').length;
      expect(failedSteps(firstRun), 'precondition: the first Run recorded no failed step').toBe(0);
      expect(failedSteps(secondRun), 'precondition: the second Run recorded exactly one failed step').toBe(1);

      for (const run of runs) {
        await kata.ui.runDetail.readPastRunInFull({ ...place, run });
      }

      const [, history] = await api.tests.listRunHistory(seed.id);
      expect(history.map(item => item.id).sort(), 'the Run history API lists both Runs').toEqual(runs.map(run => run.id).sort());
      expect(history.map(item => item.status).sort(), 'the Run history API keeps the passed and the failed verdict').toEqual(['failed', 'passed']);
      await kata.ui.testDetail.open({ ...place, testId: seed.id });
      await kata.ui.testDetail.expectRunHistoryRows({ runIds: runs.map(run => run.id), passed: 1, failed: 1, aborted: 0 });
    },
  );

  test(
    'BK-2150: should keep an archived Test with Runs as evidence in Story traceability, marked Archived',
    { tag: ['@critical', '@regression'] },
    async ({ test: kata }) => {
      test.slow();
      const { api, arena } = member;
      const isolated = await seeds.seedIsolatedModule({ api, arena, atcCount: 2 });
      const seed = await seeds.seedWithHistory({
        api,
        arena: isolated.arena,
        chainLength: 2,
        atcIds: isolated.atcIds,
        tags: [],
        finishedRuns: 1,
        plans: 0,
      });
      const [, history] = await api.tests.listRunHistory(seed.id);
      expect(history, 'precondition: the Test has one finished Run').toHaveLength(1);
      const [{ id: runId }] = history;
      const storyId = isolated.userStoryId;

      const [, before] = await api.structure.readStoryTraceability({ projectId: arena.project.id, storyId });
      const atcsBefore = before.criteria.flatMap(criterion => criterion.atcs);
      expect(atcsBefore.map(item => item.id).sort(), 'precondition: the story chain holds the two ATCs').toEqual([...isolated.atcIds].sort());
      for (const item of atcsBefore) {
        expect(item.test?.id, 'precondition: the Test chains the ATC').toBe(seed.id);
        expect(item.test?.archived_at ?? null, 'precondition: the chained Test is live').toBeNull();
        expect(item.latest_run?.run_id, 'precondition: the latest Run of the ATC is the finished Run').toBe(runId);
      }

      await api.tests.archiveTest(seed.id);

      const [, after] = await api.structure.readStoryTraceability({ projectId: arena.project.id, storyId });
      const atcsAfter = after.criteria.flatMap(criterion => criterion.atcs);
      expect(atcsAfter.map(item => item.id).sort(), 'the story chain still holds the two ATCs').toEqual([...isolated.atcIds].sort());
      for (const item of atcsAfter) {
        expect(item.test?.id, 'the archived Test is still listed under the ATC').toBe(seed.id);
        expect(item.test?.archived_at ?? null, 'the listed Test is marked archived').not.toBeNull();
        expect(item.latest_run?.run_id, 'the latest Run is still listed under the ATC').toBe(runId);
      }

      await kata.ui.traceability.expectArchivedTestAsEvidence({
        projectSlug: arena.project.slug,
        workspaceId: arena.workspaceId,
        storyId,
        testTitle: seed.title,
        rows: atcsAfter.map(item => ({ atcId: item.id, atcTitle: item.title })),
      });
    },
  );
});
