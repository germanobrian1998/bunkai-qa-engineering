import type { SeededRun } from '@data/types';
import type { Download, Locator } from '@playwright/test';
import type { TestContextOptions } from '@TestContext';

import { ACTIVE_WORKSPACE_COOKIE, JUNIT_REPORT } from '@data/constants';
import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { activeWorkspaceCookie } from '@utils/cookies';
import { atc, step } from '@utils/decorators';

const CONTENT_TIMEOUT_MS = 30_000;
const TOAST_GONE_TIMEOUT_MS = 15_000;
const DOWNLOAD_TRY_TIMEOUT_MS = 10_000;
const STATUS_TOKEN = { passed: 'pass', failed: 'fail' } as const;

export class RunDetailPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private readonly downloadButton = () => this.page.getByTestId('runner-download-junit-button');

  private async downloadOnClick(button: Locator, timeout?: number): Promise<Download> {
    const [file] = await Promise.all([this.page.waitForEvent('download', { timeout }), button.click({ timeout })]);
    return file;
  }

  private async downloadOnceHydrated(button: Locator): Promise<Download> {
    let file: Download | undefined;
    await expect(async () => {
      file = await this.downloadOnClick(button, DOWNLOAD_TRY_TIMEOUT_MS);
    }, 'a click on the hydrated download button starts the download').toPass({ timeout: CONTENT_TIMEOUT_MS });
    return file!;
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

  @atc('BK-2877')
  async expectDownloadOfferedAfterCompare(args: { projectSlug: string, workspaceId: string, runId: string }): Promise<void> {
    await this.goto(args);
    await expect(this.downloadButton(), 'exactly one download button is shown').toHaveCount(1);
    await expect(
      this.page.locator('[data-testid="runner-compare-button"] + [data-testid="runner-download-junit-button"]'),
      'the download button comes directly after the compare button',
    ).toBeVisible();
    await expect(this.page.getByTestId('runner-compare-button')).toHaveText(JUNIT_REPORT.compareLabel);
    await expect(this.downloadButton()).toHaveText(JUNIT_REPORT.buttonLabel);
  }

  @atc('BK-2880')
  async downloadReportAndConfirmByName(args: {
    projectSlug: string
    workspaceId: string
    runId: string
    expectedFilename: string
    attempts: number
  }): Promise<void> {
    await this.goto(args);
    const download = this.downloadButton();
    for (let attempt = 1; attempt <= args.attempts; attempt++) {
      if (attempt > 1) {
        await expect(this.page.getByText(JUNIT_REPORT.toastTitle), `the toast of attempt ${attempt - 1} is gone`).toBeHidden({ timeout: TOAST_GONE_TIMEOUT_MS });
      }
      await expect(download).toBeEnabled();
      const file = attempt === 1 ? await this.downloadOnceHydrated(download) : await this.downloadOnClick(download);
      expect(file.suggestedFilename(), `attempt ${attempt} saves the named file`).toBe(args.expectedFilename);
      await expect(this.page.getByText(JUNIT_REPORT.toastTitle), `attempt ${attempt} is confirmed by a toast`).toBeVisible();
      await expect(this.page.getByText(`Saved as ${args.expectedFilename}.`), `attempt ${attempt} names the saved file`).toBeVisible();
    }
  }
}
