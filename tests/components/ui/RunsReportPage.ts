import type { ReportWindow } from '@data/types';
import type { Locator } from '@playwright/test';
import type { CiDetails, RunReportItem, RunReportPage, RunReportTotals, RunUploadResponse } from '@schemas/runs.types';
import type { TestContextOptions } from '@TestContext';
import type { InterceptedData } from '@ui/UiBase';

import { ACTIVE_WORKSPACE_COOKIE } from '@data/constants';
import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { atc, step } from '@utils/decorators';

type Mode = 'all' | 'manual' | 'automated';
type Status = Exclude<RunReportItem['status'], 'running'>;
type ModeTotal = 'manual' | 'automated';

const REPORT_REQUEST = /\/runs\/report\?/;
const UPLOAD_REQUEST = /\/runs\/uploads\?/;
const DIALOG_TIMEOUT_MS = 30_000;
const EXECUTORS_BY_MODE: Record<Mode, string[]> = { all: [], manual: ['human'], automated: ['agent', 'ci'] };
const MODE_LABEL: Record<Exclude<Mode, 'all'>, string> = { manual: 'Manual', automated: 'Automated' };
const EXECUTOR_LABELS: Record<Exclude<Mode, 'all'>, string[]> = { manual: ['Human'], automated: ['Agent', 'CI'] };
const TOTAL_CHIPS: { id: string, label: RegExp }[] = [
  { id: 'passed', label: /^Passed\s*\d+$/ },
  { id: 'failed', label: /^Failed\s*\d+$/ },
  { id: 'manual', label: /^Manual\s*\d+$/ },
  { id: 'automated', label: /^Automated\s*\d+$/ },
];

export class RunsReportPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private readonly visible = (testId: string | RegExp) => this.page.getByTestId(testId).filter({ visible: true });
  private readonly rows = () => this.page.getByTestId('report-rows').getByRole('row');
  private readonly modeGroup = () => this.visible('report-filter-mode');
  private readonly modeButton = (mode: Mode) => this.visible(`report-mode-${mode}`);
  private readonly total = (name: ModeTotal | 'passed' | 'failed') => this.visible(`report-total-${name}`);
  private readonly loadOlder = () => this.visible('report-load-older');
  private readonly totalsGroup = () => this.visible('report-totals');

  rowsLocator(): Locator {
    return this.rows();
  }

  totalChips(): Locator {
    return this.visible(/^report-total-/);
  }

  totalsRegion(): Locator {
    return this.totalsGroup();
  }

  private async selectMode(mode: Mode): Promise<InterceptedData<unknown, RunReportPage>> {
    return this.interceptResponse<unknown, RunReportPage>({
      action: async () => this.modeButton(mode).click(),
      urlPattern: REPORT_REQUEST,
    });
  }

  private async expectRowBadges(mode: Exclude<Mode, 'all'>): Promise<void> {
    for (const row of await this.rows().all()) {
      const badge = row.getByTestId('run-mode-badge');
      await expect(badge).toHaveAttribute('data-mode', mode);
      await expect(badge).toHaveText(MODE_LABEL[mode]);
      await expect(badge.locator('svg, img, [role="img"]')).toBeVisible();
    }
  }

  private async expectTotalChips(): Promise<void> {
    await expect(this.totalChips()).toHaveCount(TOTAL_CHIPS.length);
    for (const { id, label } of TOTAL_CHIPS) {
      await expect(this.visible(`report-total-${id}`)).toBeVisible();
      await expect(this.visible(`report-total-${id}`)).toHaveText(label);
    }
    await expect(this.totalsGroup()).not.toContainText(/Aborted/);
  }

  private async waitForReportLoaded(): Promise<void> {
    await expect(this.totalsGroup()).toHaveAttribute('aria-busy', 'false');
  }

  private async expectModeChips(expected: { manual: number, automated: number }): Promise<void> {
    await expect(this.total('manual')).toHaveText(new RegExp(String.raw`^Manual\s*${expected.manual}$`));
    await expect(this.total('automated')).toHaveText(new RegExp(String.raw`^Automated\s*${expected.automated}$`));
  }

  @step
  async goto(args: { slug: string, workspaceId?: string }): Promise<void> {
    if (args.workspaceId) {
      await this.page.context().addCookies([{ name: ACTIVE_WORKSPACE_COOKIE, value: args.workspaceId, url: this.baseUrl }]);
    }
    await this.page.goto(this.buildUrl(`/projects/${args.slug}/runs`));
    await expect(this.visible('report-filters')).toBeVisible();
  }

  private async openUploadDialog(): Promise<void> {
    await expect(async () => {
      if (await this.page.getByTestId('ci-upload-dialog').isHidden()) {
        await this.page.getByTestId('ci-upload-open').click();
      }
      await expect(this.page.getByTestId('ci-upload-dialog')).toBeVisible({ timeout: 2_000 });
    }, 'a click on the hydrated upload button opens the dialog').toPass({ timeout: DIALOG_TIMEOUT_MS });
  }

  @step
  async readTotals(): Promise<RunReportTotals> {
    await this.waitForReportLoaded();
    const read = async (name: ModeTotal | 'passed' | 'failed') => Number.parseInt((await this.total(name).innerText()).replace(/\D+/g, ''), 10);
    return {
      passed: await read('passed'),
      failed: await read('failed'),
      manual: await read('manual'),
      automated: await read('automated'),
    };
  }

  @step
  async readScopeLabel(): Promise<string> {
    await this.waitForReportLoaded();
    return (await this.visible('report-scope-label').innerText()).trim();
  }

  @step
  async expectRowsMatchIds(ids: string[]): Promise<void> {
    await expect(this.rows()).toHaveCount(ids.length);
    for (const id of ids) {
      await expect(this.visible(`report-row-${id}`)).toBeVisible();
    }
  }

  @step
  async applyDateWindow(window: ReportWindow): Promise<void> {
    const { status } = await this.interceptResponse<unknown, RunReportPage>({
      action: async () => this.visible('report-filter-date-to').fill(window.dateTo),
      urlPattern: new RegExp(String.raw`/runs/report\?(?:.*&)?date_to=${window.dateTo}(?:&|$)`),
    });
    expect(status, `date window: GET runs/report?date_to=${window.dateTo}`).toBe(200);
  }

  @step
  async applyMode(mode: Mode): Promise<void> {
    await this.selectMode(mode);
  }

  @step
  async applyStatus(status: Status): Promise<void> {
    await this.interceptResponse<unknown, RunReportPage>({
      action: async () => this.visible(`report-status-${status}`).click(),
      urlPattern: REPORT_REQUEST,
    });
  }

  @atc('BK-1963')
  async filterRunsByMode(args: { mode: Exclude<Mode, 'all'>, expectedRows: number }): Promise<void> {
    const { mode, expectedRows } = args;
    const { url } = await this.selectMode(mode);

    const params = new URL(url).searchParams;
    expect(params.getAll('executor').sort()).toEqual(EXECUTORS_BY_MODE[mode]);
    expect(params.has('mode')).toBe(false);

    await expect(this.rows()).toHaveCount(expectedRows);
    await this.expectRowBadges(mode);
    for (const row of await this.rows().all()) {
      const executorCells = EXECUTOR_LABELS[mode].map(name => row.getByRole('cell', { name, exact: true }));
      await expect(executorCells.reduce((all, cell) => all.or(cell))).toHaveCount(1);
    }

    await expect(this.visible('report-executor-human')).toHaveAttribute('aria-pressed', String(mode === 'manual'));
    await expect(this.visible('report-executor-agent')).toHaveAttribute('aria-pressed', String(mode === 'automated'));
    await expect(this.visible('report-executor-ci')).toHaveAttribute('aria-pressed', String(mode === 'automated'));
    await expect(this.modeButton(mode)).toHaveAttribute('aria-pressed', 'true');
    await expect(this.modeGroup()).toHaveAttribute('data-mode-state', mode);
    await this.expectTotalChips();
  }

  @atc('BK-1967')
  async loadOlderRunsUnderMode(args: {
    mode: 'automated'
    expected: { manual: number, automated: number, pageOneRows: number, rowsAfterPageTwo: number }
  }): Promise<void> {
    const { mode, expected } = args;
    await this.selectMode(mode);

    await this.expectModeChips(expected);
    await expect(this.rows()).toHaveCount(expected.pageOneRows);
    await expect(this.loadOlder()).toBeVisible();
    await this.expectRowBadges(mode);

    const { url } = await this.interceptResponse<unknown, RunReportPage>({
      action: async () => this.loadOlder().click(),
      urlPattern: /\/runs\/report\?.*cursor=/,
    });
    const params = new URL(url).searchParams;
    expect(params.getAll('executor').sort()).toEqual(EXECUTORS_BY_MODE[mode]);
    expect(params.get('cursor')?.length).toBeGreaterThan(0);

    await expect(this.rows()).toHaveCount(expected.rowsAfterPageTwo);
    await this.expectRowBadges(mode);
    await expect(this.loadOlder()).toBeHidden();
    await this.expectModeChips(expected);
    await this.expectTotalChips();
  }

  @atc('BK-1992')
  async openEmptyProjectUnderMode(args: { slug: string, workspaceId: string, mode: Mode }): Promise<void> {
    const { slug, workspaceId, mode } = args;
    await this.goto({ slug, workspaceId });
    if (mode !== 'all') {
      await this.selectMode(mode);
    }

    await expect(this.visible('report-empty-no-runs').getByText(/^\s*No runs yet for this Project\s*$/)).toBeVisible();
    await expect(this.page.getByTestId('report-empty-no-match')).toBeHidden();
    await expect(this.page.getByTestId('report-empty-no-automated')).toBeHidden();
    await expect(this.modeGroup()).toHaveAttribute('data-mode-state', mode);
    await expect(this.modeButton(mode)).toHaveAttribute('aria-pressed', 'true');
  }

  @atc('BK-3470')
  async uploadResultsWithCiDetails(args: {
    slug: string
    workspaceId: string
    testId: string
    environmentName: string
    xml: string
    details: Required<CiDetails>
  }): Promise<string> {
    const { details } = args;
    await this.goto({ slug: args.slug, workspaceId: args.workspaceId });
    await this.openUploadDialog();
    await this.page.getByTestId('ci-upload-test').selectOption(args.testId);
    await this.page.getByTestId('ci-upload-env').selectOption(args.environmentName);
    await this.page.getByTestId('ci-upload-input').setInputFiles({ name: 'report.xml', mimeType: 'text/xml', buffer: Buffer.from(args.xml) });
    await expect(this.page.getByTestId('ci-upload-step-map')).toBeVisible({ timeout: DIALOG_TIMEOUT_MS });
    await this.page.getByTestId('ci-upload-continue').click();
    await expect(this.page.getByTestId('ci-upload-step-confirm')).toBeVisible();

    await this.page.getByTestId('ci-upload-commit').fill(details.commit);
    await this.page.getByTestId('ci-upload-branch').fill(details.branch);
    await this.page.getByTestId('ci-upload-pipeline-name').fill(details.pipeline_name);
    await this.page.getByTestId('ci-upload-pipeline-url').fill(details.pipeline_url);
    const { status, responseBody } = await this.interceptResponse<unknown, RunUploadResponse>({
      action: async () => this.page.getByTestId('ci-upload-create').click(),
      urlPattern: UPLOAD_REQUEST,
    });

    expect(status, 'the run is created from the file').toBe(201);
    await expect(this.page.getByTestId('ci-upload-dialog')).toBeHidden();
    return responseBody!.run.id;
  }
}
