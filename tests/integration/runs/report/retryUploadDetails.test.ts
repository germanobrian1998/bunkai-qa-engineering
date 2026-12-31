import type { ApiFixture } from '@ApiFixture';
import type { SeededCiUpload } from '@data/types';
import type { CiDetailsRead } from '@schemas/runs.types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { CI_DETAILS, CONFLICT_ROWS, NO_CI_DETAILS, REPLAY_ROWS } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-2097: Keep the CI details of the first upload on a retry', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let runner: ApiFixture;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    runner = await fixtureSteps.mintBearer({ owner: member.api, workspaceId: member.arena.workspaceId, scopes: ['run:execute'], name: DataFactory.createPatName() });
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

  const expectOnlyFirstRun = async (first: SeededCiUpload, stored: CiDetailsRead): Promise<void> => {
    const [, runs] = await member.api.tests.listRunHistory(first.upload.testId);
    expect(runs.map(run => run.id), 'the retry created no second run').toEqual([first.runId]);
    const [, read] = await member.api.runs.getRun(first.runId);
    expect(read.run, 'the first run keeps its details').toMatchObject(stored);
  };

  for (const { label, first, retry, stored } of REPLAY_ROWS) {
    test(
      `BK-3492: should return the first run when the same upload is retried under one key with ${label} given an accepted upload`,
      { tag: ['@high', '@regression'] },
      async () => {
        const seeded = await seeds.seedCiUpload({ api: member.api, runner, arena: member.arena, details: first });

        await runner.runUploads.replayUploadUnderSameKey({ upload: { ...seeded.upload, details: retry }, firstRunId: seeded.runId });

        await expectOnlyFirstRun(seeded, stored);
      },
    );
  }

  for (const { label, retry } of CONFLICT_ROWS) {
    test(
      `BK-3493: should answer a conflict when the retry under one key sends ${label} given an accepted upload with only a branch`,
      { tag: ['@high', '@regression'] },
      async () => {
        const { branch } = CI_DETAILS;
        const seeded = await seeds.seedCiUpload({ api: member.api, runner, arena: member.arena, details: { branch } });

        await runner.runUploads.refuseRetryWithOtherDetails({ upload: { ...seeded.upload, details: retry } });

        await expectOnlyFirstRun(seeded, { ...NO_CI_DETAILS, branch });
      },
    );
  }
});
