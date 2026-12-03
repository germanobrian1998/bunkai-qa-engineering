import type { ApiFixture } from '@ApiFixture';
import type { ClosedRunRecipe, IsolatedArena, RunCiContext, StepMark } from '@data/types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { JUNIT_REPORT, JUNIT_VERDICT_ROWS } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { test } from '@TestFixture';

const PASSED: StepMark = { status: 'passed' };
const PENDING: StepMark = { status: 'pending' };

const CI_CONTEXT: RunCiContext = {
  branch: 'main',
  commit: 'abc1234def',
  pipelineName: 'bunkai-ci',
  pipelineUrl: DataFactory.createPipelineUrl(),
};

interface StructureRow {
  status: string
  executor: string
  chainOrder: number[]
  atcMarks: StepMark[]
  close: ClosedRunRecipe['close']
  runner?: ClosedRunRecipe['executor']
  extra: Record<string, string>
}

const STRUCTURE_ROWS: StructureRow[] = [
  { status: 'passed', executor: 'manual', chainOrder: [0], atcMarks: [PASSED], close: { kind: 'finish', verdict: 'passed' }, extra: {} },
  { status: 'passed', executor: 'manual', chainOrder: [2, 0, 1], atcMarks: [PASSED, PASSED, PASSED], close: { kind: 'finish', verdict: 'passed' }, extra: {} },
  {
    status: 'aborted',
    executor: 'agent',
    chainOrder: [2, 0, 1],
    atcMarks: [PENDING, PENDING, PENDING],
    close: { kind: 'abort', reason: JUNIT_REPORT.abortReason },
    runner: { mode: 'agent' },
    extra: { 'bunkai.abort_reason': JUNIT_REPORT.abortReason },
  },
  {
    status: 'failed',
    executor: 'CI',
    chainOrder: [2, 0, 1],
    atcMarks: [PASSED, { status: 'failed', note: JUNIT_REPORT.failureNote }, PASSED],
    close: { kind: 'finish', verdict: 'failed' },
    runner: { mode: 'ci', ci: CI_CONTEXT },
    extra: {
      'bunkai.branch': CI_CONTEXT.branch,
      'bunkai.commit': CI_CONTEXT.commit,
      'bunkai.pipeline_name': CI_CONTEXT.pipelineName,
      'bunkai.pipeline_url': CI_CONTEXT.pipelineUrl,
    },
  },
];

test.describe('BK-2785: Read the JUnit report file structure', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let module: IsolatedArena;
  let reader: ApiFixture;
  let writer: ApiFixture;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    const { workspaceId } = member.arena;
    module = await seeds.seedIsolatedModule({ api: member.api, arena: member.arena, stepCounts: [1, 2, 3] });
    reader = await fixtureSteps.mintBearer({ owner: member.api, workspaceId, scopes: ['atc:read'], name: DataFactory.createPatName() });
    writer = await fixtureSteps.mintBearer({ owner: member.api, workspaceId, scopes: ['run:execute'], name: DataFactory.createPatName() });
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

  for (const { status, executor, chainOrder, atcMarks, close, runner, extra } of STRUCTURE_ROWS) {
    test(
      `BK-2883: should write one testcase per chain position in chain order and only the bunkai.* properties the Run has given a closed Run of ${atcMarks.length} ATC(s) that is ${status} with the ${executor} executor`,
      { tag: ['@high', '@regression'] },
      async () => {
        const seeded = await seeds.seedClosedRun({
          api: member.api,
          runner: runner ? writer : undefined,
          arena: module.arena,
          recipe: {
            atcIds: chainOrder.map(created => module.atcIds[created]),
            steps: atcMarks.map((mark, position) => Array.from({ length: chainOrder[position] + 1 }).map(() => mark)),
            close,
            executor: runner,
          },
        });
        const [, oracle] = await member.api.runs.getRun(seeded.runId);

        await reader.runs.readJunitWithRunStructure({
          runId: seeded.runId,
          expected: {
            testTitle: seeded.testTitle,
            atcTitles: seeded.atcTitles,
            startedAt: oracle.run.started_at,
            finishedAt: oracle.run.finished_at,
            properties: {
              'bunkai.run_id': seeded.runId,
              'bunkai.status': status,
              'bunkai.executor_mode': runner?.mode ?? 'human',
              'bunkai.environment': seeded.environmentName,
              ...extra,
            },
          },
        });
      },
    );
  }

  for (const { label, outcome, atcIndexes, steps: marks, verdict, expected } of JUNIT_VERDICT_ROWS) {
    test(
      `BK-2884: should decide each testcase from its steps and write ${outcome} given a closed Run whose ATCs hold ${label}`,
      { tag: ['@high', '@regression'] },
      async () => {
        const seeded = await seeds.seedClosedRun({
          api: member.api,
          arena: module.arena,
          recipe: { atcIds: atcIndexes.map(index => module.atcIds[index]), steps: marks, close: { kind: 'finish', verdict } },
        });

        await reader.runs.readJunitWithStepVerdicts({ runId: seeded.runId, expected });
      },
    );
  }
});
