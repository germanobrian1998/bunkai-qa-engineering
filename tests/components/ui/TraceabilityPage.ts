import type { TestContextOptions } from '@TestContext';

import { ACTIVE_WORKSPACE_COOKIE } from '@data/constants';
import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { activeWorkspaceCookie } from '@utils/cookies';
import { atc, step } from '@utils/decorators';

const CONTENT_TIMEOUT_MS = 30_000;

export class TraceabilityPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async goto(args: { projectSlug: string, workspaceId: string, storyId: string }): Promise<void> {
    await this.page.context().addCookies([activeWorkspaceCookie({ name: ACTIVE_WORKSPACE_COOKIE, workspaceId: args.workspaceId, hostUrl: this.baseUrl })]);
    await this.page.goto(this.buildUrl(`/projects/${args.projectSlug}/traceability?story=${args.storyId}`), { waitUntil: 'commit' });
  }

  @atc('BK-2150')
  async expectArchivedTestAsEvidence(args: {
    projectSlug: string
    workspaceId: string
    storyId: string
    testTitle: string
    rows: { atcId: string, atcTitle: string }[]
  }): Promise<void> {
    const { projectSlug, workspaceId, storyId, testTitle, rows } = args;
    await this.goto({ projectSlug, workspaceId, storyId });
    for (const { atcId, atcTitle } of rows) {
      const row = this.page.getByRole('main').getByTestId(`traceability-atc-row-${atcId}`);
      await expect(row, `the chain lists the row of ATC ${atcTitle}`).toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
      await expect(row, 'the row is the row of that ATC').toContainText(atcTitle);
      await expect(row, 'the row names the Test that chains the ATC').toContainText(testTitle);
      await expect(row.getByTestId('traceability-test-archived'), 'the Test is marked Archived').toBeVisible();
      await expect(row.getByTestId('chain-placeholder-pill'), 'the row shows no placeholder pill').toHaveCount(0);
      await expect(row, 'the row is not an authoring gap').not.toContainText('No test written yet');
      await expect(row.getByText('Pass', { exact: true }), 'the row shows the latest Run result').toBeVisible();
    }
  }
}
