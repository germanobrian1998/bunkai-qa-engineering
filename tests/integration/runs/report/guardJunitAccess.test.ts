import type { ApiFixture } from '@ApiFixture';
import type { SeededClosedRun } from '@data/types';
import type { ErrorEnvelope } from '@schemas/workspace.types';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { randomUUID } from 'node:crypto';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-2785: Guard the JUnit report access', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let viewer: ApiFixture;
  let outsider: ApiFixture;
  let anonymous: ApiFixture;
  let reader: ApiFixture;
  let foreignReader: ApiFixture;
  let writer: ApiFixture;
  let ownRun: SeededClosedRun;
  let foreignRun: SeededClosedRun;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    const { workspaceId } = member.arena;
    viewer = await steps.openScopedSession({ role: 'viewer', workspaceId });
    outsider = await steps.openRoleSession({ role: 'viewer' });
    anonymous = await fixtureSteps.openAnonymousApi();
    reader = await fixtureSteps.mintBearer({ owner: member.api, workspaceId, scopes: ['atc:read'], name: DataFactory.createPatName() });
    const owner = await steps.openRoleSession({ role: 'owner' });
    foreignReader = await fixtureSteps.mintBearer({ owner, workspaceId, scopes: ['atc:read'], name: DataFactory.createPatName() });
    writer = await fixtureSteps.mintBearer({ owner: member.api, workspaceId, scopes: ['run:execute'], name: DataFactory.createPatName() });
    const recipe = { steps: [[{ status: 'passed' as const }, { status: 'passed' as const }]], close: { kind: 'finish' as const, verdict: 'passed' as const } };
    ownRun = await seeds.seedClosedRun({ api: member.api, arena: member.arena, recipe: { ...recipe, atcIds: [member.arena.atcId] } });
    const foreign = await steps.openForeignArena();
    foreignRun = await seeds.seedClosedRun({ api: foreign.api, arena: foreign.arena, recipe: { ...recipe, atcIds: [foreign.arena.atcId] } });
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

  const allowedRows = [
    { caller: 'a viewer using the session', pick: () => viewer },
    { caller: 'a PAT with atc:read', pick: () => reader },
  ];

  for (const { caller, pick } of allowedRows) {
    test(
      `BK-2896: should answer 200 with application/xml, attachment and private no-store when ${caller} downloads a closed Run`,
      { tag: ['@high', '@regression'] },
      async () => {
        const expectedFilename = `${ownRun.projectSlug}-run-${ownRun.runId.slice(0, 8)}-junit.xml`;

        await pick().runs.readJunitAsAllowedCaller({ runId: ownRun.runId, expectedFilename });
      },
    );
  }

  const refusalRows = [
    { caller: 'a signed out caller', pick: () => anonymous, expected: { status: 401, code: 'unauthorized' } as const },
    { caller: 'a PAT with run:execute only', pick: () => writer, expected: { status: 403, code: 'forbidden', reason: 'missing_capability' } as const },
  ];

  for (const { caller, pick, expected } of refusalRows) {
    test(
      `BK-2897: should answer ${expected.status} and return no Run data when ${caller} asks for the closed Run given a closed Run`,
      { tag: ['@high', '@regression'] },
      async () => {
        await pick().runs.refuseJunitToCaller({ runId: ownRun.runId, expected });
      },
    );
  }

  const withoutRequestId = (body: ErrorEnvelope): unknown => ({ code: body.error.code, message: body.error.message, details: body.error.details });

  const nonDisclosureRows = [
    { caller: 'a user of another workspace using the session', pick: () => outsider },
    { caller: 'a PAT minted by a user outside the workspace with atc:read', pick: () => foreignReader },
  ];

  for (const { caller, pick } of nonDisclosureRows) {
    test(
      `BK-2897: should answer 404 with the same body as for a missing Run and return no Run data when ${caller} asks for the closed Run of another workspace given a closed Run`,
      { tag: ['@high', '@regression'] },
      async () => {
        const expected = { status: 404, code: 'not_found' } as const;

        const [, body] = await pick().runs.refuseJunitToCaller({ runId: foreignRun.runId, expected });

        const [, missing] = await reader.runs.refuseJunitToCaller({ runId: randomUUID(), expected });
        expect(withoutRequestId(body), 'the refusal is the same body as for a missing Run').toEqual(withoutRequestId(missing));
      },
    );
  }

  test(
    'BK-2897: should answer 404 and return no Run data when a PAT with atc:read asks for a missing Run given a closed Run',
    { tag: ['@high', '@regression'] },
    async () => {
      await reader.runs.refuseJunitToCaller({ runId: randomUUID(), expected: { status: 404, code: 'not_found' } });
    },
  );
});
