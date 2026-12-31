import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { CI_DETAILS, TEST_LIFECYCLE_FIXTURE } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';
import { config } from '@variables';

test.use({ storageState: config.auth.roleStatePath('member') });

test.describe('BK-2097: Give the CI details on the upload screen', () => {
  let steps: TestLifecycleSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    await seeds.ensureEnvironment({ api: member.api, projectId: member.arena.project.id });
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

  test(
    'BK-3470: should record the four details when they are given on the Confirm step given a previewed JUnit file',
    { tag: ['@high', '@regression'] },
    async ({ test: kata }) => {
      const { arena, api } = member;
      const seeded = await seeds.seedTest({ api, arena });

      const runId = await kata.ui.runsReport.uploadResultsWithCiDetails({
        slug: arena.project.slug,
        workspaceId: arena.workspaceId,
        testId: seeded.id,
        environmentName: TEST_LIFECYCLE_FIXTURE.environmentName,
        xml: DataFactory.createJunitReport(),
        details: CI_DETAILS,
      });

      const [, runs] = await api.tests.listRunHistory(seeded.id);
      expect(runs.map(run => run.id), 'exactly one run is created').toEqual([runId]);
      const [, read] = await api.runs.getRun(runId);
      expect(read.run).toMatchObject({ executor_mode: 'ci', ...CI_DETAILS });
    },
  );
});
