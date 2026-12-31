import type { ApiFixture } from '@ApiFixture';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { RECORD_DETAILS_ROWS, TEST_LIFECYCLE_FIXTURE } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-2097: Record the CI details a pipeline script sends', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let runner: ApiFixture;
  let testId: string;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    runner = await fixtureSteps.mintBearer({ owner: member.api, workspaceId: member.arena.workspaceId, scopes: ['run:execute'], name: DataFactory.createPatName() });
    await seeds.ensureEnvironment({ api: member.api, projectId: member.arena.project.id });
    testId = (await seeds.seedTest({ api: member.api, arena: member.arena })).id;
  });

  test.afterAll(async () => {
    const errors: unknown[] = [];
    for (const dispose of [async () => seeds?.teardown(), async () => fixtureSteps?.teardown(), async () => steps?.release()]) {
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

  for (const { label, sent, stored } of RECORD_DETAILS_ROWS) {
    test(
      `BK-3468: should record exactly the details sent when a pipeline script uploads a JUnit file with ${label} given a member token with run:execute`,
      { tag: ['@high', '@regression'] },
      async () => {
        const [, body] = await runner.runUploads.recordUploadedCiDetails({
          upload: { testId, environmentName: TEST_LIFECYCLE_FIXTURE.environmentName, xml: DataFactory.createJunitReport(), details: sent },
          expected: stored,
        });

        const [, read] = await member.api.runs.getRun(body.run.id);
        expect(read.run, 'the details are stored, not only echoed').toMatchObject(stored);
      },
    );
  }
});
