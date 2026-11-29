import type { SeededRun } from '@data/types';
import type { TestContextOptions } from '@TestContext';

import { ACTIVE_WORKSPACE_COOKIE } from '@data/constants';
import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { activeWorkspaceCookie } from '@utils/cookies';
import { atc, step } from '@utils/decorators';

const CONTENT_TIMEOUT_MS = 30_000;
const STATUS_TOKEN = { passed: 'pass', failed: 'fail' } as const;

export class RunDetailPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async goto(args: { projectSlug: string, workspaceId: string, runId: string }): Promise<void> {
    await this.page.context().addCookies([activeWorkspaceCookie({ name: ACTIVE_WORKSPACE_COOKIE, workspaceId: args.workspaceId, hostUrl: this.baseUrl })]);
    await this.page.goto(this.buildUrl(`/projects/${args.projectSlug}/runs/${args.runId}`), { waitUntil: 'commit' });
    await expect(this.page.getByTestId('runner-view')).toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
    await expect(this.page.getByTestId('runner-title')).toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
  }

  @atc('BK-2147')
  async readPastRunInFull(args: { projectSlug: string, workspaceId: string, run: SeededRun }): Promise<void> {
    const { projectSlug, workspaceId, run } = args;
    await this.goto({ projectSlug, workspaceId, runId: run.id });
    await expect(this.page.getByTestId('runner-title'), 'the page is the Run of this Test').toHaveText(run.title);
    await expect(this.page.getByTestId('runner-status'), 'the Run shows its recorded verdict').toHaveText(run.verdict);
    for (const chained of run.atcs) {
      const card = this.page.getByTestId(`runner-atc-${chained.position}`);
      await expect(card, `ATC ${chained.position} is listed with its title`).toContainText(chained.title);
      await expect(
        this.page.getByTestId(`runner-atc-verdict-${chained.position}`),
        `ATC ${chained.position} shows its recorded status`,
      ).toHaveAttribute('data-status', STATUS_TOKEN[chained.status]);
      await expect(
        card.getByTestId(new RegExp(`^runner-step-${chained.position}-\\d+$`)),
        `ATC ${chained.position} lists every step`,
      ).toHaveCount(chained.steps.length);
      for (const recorded of chained.steps) {
        const row = this.page.getByTestId(`runner-step-${chained.position}-${recorded.position}`);
        await expect(row, `step ${chained.position}.${recorded.position} shows its content`).toContainText(recorded.content);
        await expect(
          row.locator('.dot'),
          `step ${chained.position}.${recorded.position} shows its recorded status`,
        ).toHaveAttribute('data-status', STATUS_TOKEN[recorded.status]);
      }
    }
  }
}
