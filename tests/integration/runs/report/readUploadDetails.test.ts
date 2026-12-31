import type { ApiFixture } from '@ApiFixture';
import type { RunReadSurface, SeededCiUpload } from '@data/types';
import type { CiDetailsRead } from '@schemas/runs.types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { CI_DETAILS } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { test } from '@TestFixture';

const DETAILS = { ...CI_DETAILS, branch: DataFactory.createBranchName() } satisfies CiDetailsRead;

const SURFACES: { surface: RunReadSurface, name: string }[] = [
  { surface: 'detail', name: 'the run detail' },
  { surface: 'history', name: 'the Test run history' },
  { surface: 'report', name: 'the Project runs report' },
  { surface: 'compare', name: 'the comparison' },
];

test.describe('BK-2097: Read the CI details on every surface', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let reader: ApiFixture;
  let run: SeededCiUpload;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    reader = await fixtureSteps.mintBearer({ owner: member.api, workspaceId: member.arena.workspaceId, scopes: ['run:execute', 'atc:read'], name: DataFactory.createPatName() });
    run = await seeds.seedCiUpload({ api: member.api, runner: reader, arena: member.arena, details: DETAILS });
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

  for (const { surface, name } of SURFACES) {
    test(
      `BK-3496: should return the four details when the run is read on ${name} given a run uploaded with them`,
      { tag: ['@high', '@regression'] },
      async () => {
        await reader.runUploads.readCiDetailsOnSurface({ surface, run, expected: DETAILS });
      },
    );
  }
});
