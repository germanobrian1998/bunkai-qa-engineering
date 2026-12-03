import type { IsolatedArena } from '@data/types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { JUNIT_ROUND_TRIP_ROWS } from '@data/constants';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { test } from '@TestFixture';

test.describe('BK-2785: Round trip the JUnit report through Upload CI results', () => {
  let steps: TestLifecycleSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let module: IsolatedArena;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    module = await seeds.seedIsolatedModule({ api: member.api, arena: member.arena, stepCounts: [1, 1] });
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

  for (const { label, steps: marks, close, verdict } of JUNIT_ROUND_TRIP_ROWS) {
    test(
      `BK-2904: should map every testcase to a chain step and give the new CI Run the verdict ${verdict} when the file of ${label} is uploaded to the same Test given an unchanged chain`,
      { tag: ['@high', '@regression'] },
      async () => {
        const seeded = await seeds.seedClosedRun({
          api: member.api,
          arena: module.arena,
          recipe: { atcIds: module.atcIds, steps: marks, close },
        });

        await member.api.runs.roundTripJunitThroughUpload({
          runId: seeded.runId,
          testId: seeded.testId,
          environmentName: seeded.environmentName,
          expected: { verdict, entryCount: module.atcIds.length },
        });
      },
    );
  }
});
