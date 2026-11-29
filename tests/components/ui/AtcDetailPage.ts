import type { TestContextOptions } from '@TestContext';

import { ACTIVE_WORKSPACE_COOKIE } from '@data/constants';
import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { activeWorkspaceCookie } from '@utils/cookies';
import { atc, step } from '@utils/decorators';

const CONTENT_TIMEOUT_MS = 30_000;

export class AtcDetailPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async goto(args: { projectSlug: string, workspaceId: string, atcId: string }): Promise<void> {
    await this.page.context().addCookies([activeWorkspaceCookie({ name: ACTIVE_WORKSPACE_COOKIE, workspaceId: args.workspaceId, hostUrl: this.baseUrl })]);
    await this.page.goto(this.buildUrl(`/projects/${args.projectSlug}/atcs/${args.atcId}`), { waitUntil: 'commit' });
  }

  @atc('BK-2185')
  async expectUsageOfLiveTestsOnly(args: {
    projectSlug: string
    workspaceId: string
    atcId: string
    state: 'live' | 'archived'
    liveTitles: string[]
    archivedTitle: string
  }): Promise<void> {
    const { projectSlug, workspaceId, atcId, state, liveTitles, archivedTitle } = args;
    await this.goto({ projectSlug, workspaceId, atcId });
    if (state === 'archived') {
      await expect(this.page.getByTestId('atc-archived-banner'), 'the archived ATC page rendered').toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
    }
    else {
      await expect(this.page.getByTestId('atc-editor-code'), 'the live ATC page rendered').toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
      await expect(this.page.getByTestId('atc-archived-banner'), 'the live ATC page shows no archived banner').toHaveCount(0);
    }
    const usage = this.page.getByTestId('atc-usage');
    await expect(usage, 'the usage section rendered').toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
    for (const title of liveTitles) {
      await expect(usage, 'the usage lists a live chaining Test').toContainText(title);
    }
    const count = liveTitles.length;
    await expect(
      this.page.getByTestId('atc-usage-count'),
      'the usage count equals the live chaining Tests',
    ).toHaveText(new RegExp(`^Used in ${count} ${count === 1 ? 'test' : 'tests'}$`));
    await expect(usage, 'the usage leaves out the archived Test').not.toContainText(archivedTitle);
  }
}
