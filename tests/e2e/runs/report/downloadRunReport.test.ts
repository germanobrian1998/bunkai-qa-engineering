import type { ApiFixture } from '@ApiFixture';
import type { ClosedRunRecipe, IsolatedArena, RunCiContext, StepMark } from '@data/types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { JUNIT_REPORT } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { test } from '@TestFixture';
import { config } from '@variables';

test.use({ storageState: config.auth.roleStatePath('member') });

const PASSED: StepMark = { status: 'passed' };
const FAILED: StepMark = { status: 'failed', note: JUNIT_REPORT.failureNote };
const PENDING: StepMark = { status: 'pending' };

const CI_CONTEXT: RunCiContext = {
  branch: 'main',
  commit: 'abc1234def',
  pipelineName: 'bunkai-ci',
  pipelineUrl: DataFactory.createPipelineUrl(),
};

interface ButtonRow {
  status: string
  executor: string
  mark: StepMark
  close: ClosedRunRecipe['close']
  runner?: ClosedRunRecipe['executor']
}

const BUTTON_ROWS: ButtonRow[] = [
  { status: 'Passed', executor: 'manual', mark: PASSED, close: { kind: 'finish', verdict: 'passed' } },
  { status: 'Failed', executor: 'manual', mark: FAILED, close: { kind: 'finish', verdict: 'failed' } },
  { status: 'Aborted', executor: 'manual', mark: PENDING, close: { kind: 'abort', reason: JUNIT_REPORT.abortReason } },
  { status: 'Failed', executor: 'agent', mark: FAILED, close: { kind: 'finish', verdict: 'failed' }, runner: { mode: 'agent' } },
  { status: 'Failed', executor: 'CI', mark: FAILED, close: { kind: 'finish', verdict: 'failed' }, runner: { mode: 'ci', ci: CI_CONTEXT } },
];

test.describe('BK-2785: Download a closed Run as a JUnit XML report', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let module: IsolatedArena;
  let writer: ApiFixture;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    module = await seeds.seedIsolatedModule({ api: member.api, arena: member.arena, stepCounts: [1] });
    writer = await fixtureSteps.mintBearer({
      owner: member.api,
      workspaceId: member.arena.workspaceId,
      scopes: ['run:execute'],
      name: DataFactory.createPatName(),
    });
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

  for (const { status, executor, mark, close, runner } of BUTTON_ROWS) {
    test(
      `BK-2877: should show exactly one Download JUnit XML button right after Compare with previous run on a Run that is ${status} with the ${executor} executor given a Member opening a closed Run`,
      { tag: ['@high', '@regression'] },
      async ({ test: kata }) => {
        const seeded = await seeds.seedClosedRun({
          api: member.api,
          runner: runner ? writer : undefined,
          arena: module.arena,
          recipe: { atcIds: module.atcIds, steps: [[mark]], close, executor: runner },
        });

        await kata.ui.runDetail.expectDownloadOfferedAfterCompare({
          projectSlug: seeded.projectSlug,
          workspaceId: seeded.workspaceId,
          runId: seeded.runId,
        });
      },
    );
  }

  test(
    'BK-2880: should save a file named after the Project slug and the first 8 characters of the Run id and confirm it by name when Download JUnit XML is chosen twice given a closed Run',
    { tag: ['@high', '@regression'] },
    async ({ test: kata }) => {
      const seeded = await seeds.seedClosedRun({
        api: member.api,
        arena: module.arena,
        recipe: { atcIds: module.atcIds, steps: [[FAILED]], close: { kind: 'finish', verdict: 'failed' } },
      });

      await kata.ui.runDetail.downloadReportAndConfirmByName({
        projectSlug: seeded.projectSlug,
        workspaceId: seeded.workspaceId,
        runId: seeded.runId,
        expectedFilename: `${seeded.projectSlug}-run-${seeded.runId.slice(0, 8)}-junit.xml`,
        attempts: 2,
      });
    },
  );
});
