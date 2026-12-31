import type { ApiFixture } from '@ApiFixture';
import type { TestLifecycleSession } from '@steps/TestLifecycleSteps';

import { CI_DETAILS, INVALID_DETAIL_ROWS, TEST_LIFECYCLE_FIXTURE } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { TestLifecycleSteps } from '@steps/TestLifecycleSteps';
import { TestSeedSteps } from '@steps/TestSeedSteps';
import { expect, test } from '@TestFixture';

test.describe('BK-2097: Refuse an upload with invalid details or without write access', () => {
  let steps: TestLifecycleSteps;
  let fixtureSteps: RunFixtureSteps;
  let seeds: TestSeedSteps;
  let member: TestLifecycleSession;
  let runner: ApiFixture;
  let viewer: ApiFixture;
  let viewerRunner: ApiFixture;
  let viewerReader: ApiFixture;
  let memberReader: ApiFixture;
  let detailsTestId: string;
  let accessTestId: string;

  test.beforeAll(async ({ playwright }) => {
    steps = new TestLifecycleSteps({ playwright });
    fixtureSteps = new RunFixtureSteps({ playwright });
    seeds = new TestSeedSteps();
    member = await steps.openMemberArena();
    viewer = await steps.openScopedSession({ role: 'viewer', workspaceId: member.arena.workspaceId });
    runner = await fixtureSteps.mintBearer({ owner: member.api, workspaceId: member.arena.workspaceId, scopes: ['run:execute'], name: DataFactory.createPatName() });
    viewerRunner = await fixtureSteps.mintBearer({ owner: viewer, workspaceId: member.arena.workspaceId, scopes: ['run:execute'], name: DataFactory.createPatName() });
    viewerReader = await fixtureSteps.mintBearer({ owner: viewer, workspaceId: member.arena.workspaceId, scopes: ['atc:read'], name: DataFactory.createPatName() });
    memberReader = await fixtureSteps.mintBearer({ owner: member.api, workspaceId: member.arena.workspaceId, scopes: ['atc:read'], name: DataFactory.createPatName() });
    await seeds.ensureEnvironment({ api: member.api, projectId: member.arena.project.id });
    detailsTestId = (await seeds.seedTest({ api: member.api, arena: member.arena })).id;
    accessTestId = (await seeds.seedTest({ api: member.api, arena: member.arena })).id;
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

  const expectNoRun = async (testId: string): Promise<void> => {
    const [, runs] = await member.api.tests.listRunHistory(testId);
    expect(runs, 'the refused upload created no run').toEqual([]);
  };

  for (const { label, field, value, secrets } of INVALID_DETAIL_ROWS) {
    test(
      `BK-3479: should refuse the upload naming ${field} when the script sends ${label} given a member token with run:execute`,
      { tag: ['@high', '@regression'] },
      async () => {
        await runner.runUploads.refuseUploadWithInvalidDetail({
          upload: { testId: detailsTestId, environmentName: TEST_LIFECYCLE_FIXTURE.environmentName, xml: DataFactory.createJunitReport(), details: { [field]: value } },
          field,
          secrets,
        });

        await expectNoRun(detailsTestId);
      },
    );
  }

  const callers = [
    { caller: 'a signed-in viewer', pick: () => viewer, reason: 'insufficient_permissions' },
    { caller: 'a viewer token with run:execute', pick: () => viewerRunner, reason: 'insufficient_permissions' },
    { caller: 'a viewer token with atc:read', pick: () => viewerReader, reason: 'missing_capability' },
    { caller: 'a member token without run:execute', pick: () => memberReader, reason: 'missing_capability' },
  ] as const;

  const payloads = [
    { sent: 'the four details', details: CI_DETAILS },
    { sent: 'no details', details: {} },
  ];

  for (const { caller, pick, reason } of callers) {
    for (const { sent, details } of payloads) {
      test(
        `BK-3483: should not allow the upload with ${sent} when the caller is ${caller} given a live Test`,
        { tag: ['@high', '@regression'] },
        async () => {
          await pick().runUploads.refuseUploadToCaller({
            upload: { testId: accessTestId, environmentName: TEST_LIFECYCLE_FIXTURE.environmentName, xml: DataFactory.createJunitReport(), details },
            reason,
          });

          await expectNoRun(accessTestId);
        },
      );
    }
  }
});
