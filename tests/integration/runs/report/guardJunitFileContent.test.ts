import type { ApiFixture } from '@ApiFixture';
import type { IsolatedArena, SeededClosedRun } from '@data/types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { JUNIT_TEXT_ROWS } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-2785: Guard the JUnit report file content', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let module: IsolatedArena;
  let reader: ApiFixture;
  let writer: ApiFixture;
  const patName = DataFactory.createPatName();
  const stepEvidenceUrl = DataFactory.createEvidenceUrl();
  const runEvidenceUrl = DataFactory.createEvidenceUrl();
  let agentRun: SeededClosedRun;
  let submittedRun: SeededClosedRun;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    const { workspaceId } = member.arena;
    module = await seeds.seedIsolatedModule({ api: member.api, arena: member.arena, stepCounts: [2, 1] });
    reader = await fixtureSteps.mintBearer({ owner: member.api, workspaceId, scopes: ['atc:read'], name: DataFactory.createPatName() });
    writer = await fixtureSteps.mintBearer({ owner: member.api, workspaceId, scopes: ['run:execute'], name: patName });
    agentRun = await seeds.seedClosedRun({
      api: member.api,
      runner: writer,
      arena: module.arena,
      recipe: {
        atcIds: [module.atcIds[1]],
        steps: [[{ status: 'passed', evidenceUrl: stepEvidenceUrl }]],
        close: { kind: 'finish', verdict: 'passed' },
        executor: { mode: 'agent' },
      },
    });
    submittedRun = await seeds.seedSubmittedRun({ api: member.api, runner: writer, arena: module.arena, evidenceUrls: [runEvidenceUrl] });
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

  for (const { label, outcome, note, expected } of JUNIT_TEXT_ROWS) {
    test(
      `BK-2891: should ${outcome} when a failed step note holds ${label} given a closed Run`,
      { tag: ['@high', '@regression'] },
      async () => {
        const seeded = await seeds.seedClosedRun({
          api: member.api,
          arena: module.arena,
          recipe: {
            atcIds: [module.atcIds[0]],
            steps: [[{ status: 'failed', note }, { status: 'passed' }]],
            close: { kind: 'finish', verdict: 'failed' },
          },
        });

        await reader.runs.readJunitWithEscapedText({ runId: seeded.runId, expected });
      },
    );
  }

  const leakRows = [
    { value: 'the executor_name', run: () => agentRun, read: (run: { executor_name: string | null }) => run.executor_name, seeded: () => patName },
    { value: 'the executor_user_id', run: () => agentRun, read: (run: { executor_user_id: string | null }) => run.executor_user_id, seeded: () => undefined },
    { value: 'an evidence URL of the Run', run: () => submittedRun, read: (run: { evidence_urls: string[] }) => run.evidence_urls[0], seeded: () => runEvidenceUrl },
    { value: 'the evidence_url of a step', run: () => agentRun, read: (run: { atcs: { steps: { evidence_url: string | null }[] }[] }) => run.atcs[0].steps[0].evidence_url, seeded: () => stepEvidenceUrl },
  ];

  for (const { value, run, read, seeded: seededValue } of leakRows) {
    test(
      `BK-2895: should write ${value} nowhere in the file, its name or its headers given a closed Run that carries it`,
      { tag: ['@high', '@regression'] },
      async () => {
        const seeded = run();
        const [, json] = await member.api.runs.getRun(seeded.runId);
        const sensitive = read(json.run);
        expect(sensitive, 'precondition: the Run JSON holds the value').toEqual(seededValue() ?? expect.any(String));

        await reader.runs.readJunitWithoutPrivateData({ runId: seeded.runId, forbidden: [sensitive as string] });
      },
    );
  }
});
