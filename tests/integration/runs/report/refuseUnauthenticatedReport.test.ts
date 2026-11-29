import type { FixtureProject } from '@data/types';
import { RUN_FIXTURES } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { RunFixtureSteps } from '@steps/RunFixtureSteps';
import { test } from '@TestFixture';

test.describe('BK-225: Report endpoint refuses callers without a valid credential', () => {
  let steps: RunFixtureSteps;
  let project: FixtureProject;

  test.beforeAll(async ({ playwright }) => {
    steps = new RunFixtureSteps({ playwright });
    const session = await steps.openOwnerSession();
    project = await steps.discoverProject({ api: session.owner, role: 'owner', workspaceId: session.workspaceId, slug: RUN_FIXTURES.main.slug });
  });

  test.afterAll(async () => {
    await steps?.teardown();
  });

  const rows = [
    { credential: 'without any credential', token: null, expectedMessage: 'Authentication required.' },
    { credential: 'with an invalid PAT', token: DataFactory.createInvalidToken(), expectedMessage: 'Invalid token.' },
  ];

  for (const { credential, token, expectedMessage } of rows) {
    test(
      `BK-2776: should answer 401 unauthorized and return no run data when the runs report is called ${credential}`,
      { tag: ['@high', '@regression'] },
      async () => {
        const caller = await steps.openAnonymousApi();
        if (token) {
          caller.setAuthToken(token);
        }

        await caller.runs.refuseReportWithoutValidCredential({ projectId: project.id, expectedMessage });
      },
    );
  }
});
