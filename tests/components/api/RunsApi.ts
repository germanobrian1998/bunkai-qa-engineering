import type { JunitStructureExpectation, JunitTextExpectation, JunitVerdictExpectation, ReportWindow, RunCiContext, RunReadsBaseline, RunReadsScope } from '@data/types';
import type { APIResponse } from '@playwright/test';
import type { RunComparison, RunReportItem, RunReportPage, RunResponse, RunSubmissionBody, RunSubmissionResponse, RunUploadResponse, WorkspaceRun, WorkspaceRuns } from '@schemas/runs.types';
import type { FinishRunBody, FinishRunResponse, MarkStepBody, MarkStepResponse, RunAbortBody, StartRunBody, StartRunResponse } from '@schemas/tests.types';
import type { ErrorEnvelope } from '@schemas/workspace.types';
import type { TestContextOptions } from '@TestContext';

import { randomUUID } from 'node:crypto';

import { ApiBase } from '@api/ApiBase';
import { JUNIT_REPORT, TEST_LIFECYCLE } from '@data/constants';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';
import { isWellFormed, parseJunit } from '@utils/junitReport';

const READ_PAGE_CAP = 40;

const DATABASE_ERROR_TEXT = /invalid input (syntax|value)|out of range|date\/time field|violates|SQLSTATE|relation "|column "/i;

export class RunsApi extends ApiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private expectTotalsAndScope(page: RunReportPage): void {
    for (const key of ['passed', 'failed', 'manual', 'automated']) {
      expect(page.totals).toHaveProperty(key);
    }
    expect(page.totals).not.toHaveProperty('aborted');
    expect(page.totals).not.toHaveProperty('running');
    expect(page.scope).toHaveProperty('has_runs');
    expect(page.scope).toHaveProperty('has_automated');
  }

  private reportPath(projectId: string): string {
    return `/v1/projects/${projectId}/runs/report`;
  }

  private toQueryString(query: Record<string, string[]>): string {
    const params = new URLSearchParams();
    for (const [key, values] of Object.entries(query)) {
      for (const value of values) {
        params.append(key, value);
      }
    }
    const text = params.toString();
    return text === '' ? '' : `?${text}`;
  }

  private readReason(body: ErrorEnvelope): unknown {
    const details = body.error.details;
    return typeof details === 'object' && details !== null ? (details as { reason?: unknown }).reason : undefined;
  }

  @step
  async startRun(args: {
    testId: string
    environmentId: string
    executorMode?: 'agent' | 'ci'
    ci?: RunCiContext
  }): Promise<[APIResponse, StartRunResponse]> {
    const body: StartRunBody = { test_id: args.testId, environment_id: args.environmentId };
    if (args.executorMode !== undefined) {
      body.executor_mode = args.executorMode;
    }
    if (args.ci !== undefined) {
      body.branch = args.ci.branch;
      body.commit = args.ci.commit;
      body.pipeline_name = args.ci.pipelineName;
      body.pipeline_url = args.ci.pipelineUrl;
    }
    const [response, started] = await this.apiPOST<StartRunResponse, StartRunBody>(
      '/v1/runs',
      body,
      { headers: { 'Idempotency-Key': randomUUID() } },
    );
    expect(response.status()).toBe(201);
    return [response, started];
  }

  @step
  async markStep(args: {
    runId: string
    stepId: string
    status: MarkStepBody['status']
    note?: string
    evidenceUrl?: string
  }): Promise<[APIResponse, MarkStepResponse]> {
    const body: MarkStepBody = { status: args.status };
    if (args.note !== undefined) {
      body.note = args.note;
    }
    if (args.evidenceUrl !== undefined) {
      body.evidence_url = args.evidenceUrl;
    }
    const [response, marked] = await this.apiPOST<MarkStepResponse, MarkStepBody>(
      `/v1/runs/${args.runId}/steps/${args.stepId}/mark`,
      body,
      { headers: { 'Idempotency-Key': randomUUID() } },
    );
    expect(response.status()).toBe(200);
    return [response, marked];
  }

  @step
  async finishRun(args: { runId: string, verdict: FinishRunBody['verdict'] }): Promise<[APIResponse, FinishRunResponse]> {
    const [response, body] = await this.apiPOST<FinishRunResponse, FinishRunBody>(
      `/v1/runs/${args.runId}/finish`,
      { verdict: args.verdict },
    );
    expect(response.status()).toBe(200);
    return [response, body];
  }

  @step
  async abortRun(args: { runId: string, reason: string }): Promise<APIResponse> {
    const [response] = await this.apiPOST<unknown, RunAbortBody>(`/v1/runs/${args.runId}/abort`, { reason: args.reason });
    if (response.status() === 409) {
      const [read, body] = await this.apiGET<RunResponse>(`/v1/runs/${args.runId}`);
      expect(read.status()).toBe(200);
      expect(body.run.status, 'an abort refused as already closed leaves a Run that is no longer running').not.toBe('running');
      return response;
    }
    expect(response.status()).toBe(200);
    return response;
  }

  @step
  async getRun(runId: string): Promise<[APIResponse, RunResponse]> {
    const [response, body] = await this.apiGET<RunResponse>(`/v1/runs/${runId}`);
    expect(response.status()).toBe(200);
    return [response, body];
  }

  @step
  async getJunit(args: { runId: string }): Promise<[APIResponse, string]> {
    const [response] = await this.apiGET<unknown>(`/v1/runs/${args.runId}/junit`);
    return [response, await response.text()];
  }

  @step
  async submitRun(args: {
    testId: string
    environment: string
    verdict: RunSubmissionBody['verdict']
    results: RunSubmissionBody['steps'][number]['result'][]
    evidenceUrls: string[]
  }): Promise<[APIResponse, RunSubmissionResponse]> {
    const [response, body] = await this.apiPOST<RunSubmissionResponse, RunSubmissionBody>('/v1/runs/submissions', {
      test_id: args.testId,
      environment: args.environment,
      verdict: args.verdict,
      duration_seconds: 5,
      steps: args.results.map((result, index) => ({ position: index + 1, result })),
      evidence_urls: args.evidenceUrls,
    });
    expect(response.status()).toBe(201);
    return [response, body];
  }

  @step
  async postUpload(args: { testId: string, environmentName: string, xml: string }): Promise<[APIResponse, RunUploadResponse]> {
    const [response, body] = await this.apiPOST<RunUploadResponse, string>('/v1/runs/uploads', args.xml, {
      headers: { 'Content-Type': 'application/xml' },
      params: { test_id: args.testId, environment: args.environmentName },
    });
    return [response, body];
  }

  @step
  async getReport(args: { projectId: string, query?: Record<string, string[]> }): Promise<[APIResponse, RunReportPage]> {
    const [response, body] = await this.apiGET<RunReportPage>(
      `${this.reportPath(args.projectId)}${this.toQueryString(args.query ?? {})}`,
    );
    return [response, body];
  }

  @step
  async getReportError(args: { projectId: string, query?: Record<string, string[]> }): Promise<[APIResponse, ErrorEnvelope]> {
    const [response, body] = await this.apiGET<ErrorEnvelope>(
      `${this.reportPath(args.projectId)}${this.toQueryString(args.query ?? {})}`,
    );
    return [response, body];
  }

  @step
  async readModuleReport(args: { projectId: string, moduleId: string }): Promise<[APIResponse, Pick<RunReportPage, 'totals' | 'scope' | 'items'>]> {
    const items: RunReportItem[] = [];
    let cursor: string | null = null;
    for (let pageNumber = 0; pageNumber < READ_PAGE_CAP; pageNumber++) {
      const query: Record<string, string[]> = cursor === null
        ? { module_id: [args.moduleId], limit: ['50'] }
        : { module_id: [args.moduleId], limit: ['50'], cursor: [cursor] };
      const [response, page] = await this.getReport({ projectId: args.projectId, query });
      expect(response.status()).toBe(200);
      items.push(...page.items);
      cursor = page.next_cursor;
      if (cursor === null) {
        return [response, { totals: page.totals, scope: page.scope, items }];
      }
    }
    throw new Error(`GET ${this.reportPath(args.projectId)}: the runs of module ${args.moduleId} were not covered within ${READ_PAGE_CAP} pages`);
  }

  @step
  async readWorkspaceRuns(args: { workspaceId: string, projectId: string, testId: string, since: string }): Promise<[APIResponse, { rows: WorkspaceRun[], runCount: number }]> {
    const rows: WorkspaceRun[] = [];
    const floor = Date.parse(args.since);
    let cursor: string | null = null;
    for (let pageNumber = 0; pageNumber < READ_PAGE_CAP; pageNumber++) {
      const params: Record<string, string> = cursor === null
        ? { project_id: args.projectId, limit: '50' }
        : { project_id: args.projectId, limit: '50', cursor };
      const [response, page] = await this.apiGET<WorkspaceRuns>(`/v1/workspaces/${args.workspaceId}/runs`, { params });
      expect(response.status()).toBe(200);
      rows.push(...page.items.filter(row => row.test_id === args.testId));
      cursor = page.next_cursor;
      const oldest = page.items.at(-1);
      const coveredFloor = oldest !== undefined && Date.parse(oldest.started_at) < floor;
      if (cursor === null || coveredFloor) {
        return [response, { rows, runCount: page.workspace_run_count }];
      }
    }
    throw new Error(`GET /v1/workspaces/${args.workspaceId}/runs: the runs of Test ${args.testId} were not covered within ${READ_PAGE_CAP} pages`);
  }

  @step
  async readCompare(runId: string): Promise<[APIResponse, RunComparison]> {
    const [response, body] = await this.apiGET<RunComparison>(`/v1/runs/${runId}/compare`);
    expect(response.status()).toBe(200);
    return [response, body];
  }

  @step
  async captureRunReads(scope: RunReadsScope): Promise<RunReadsBaseline> {
    const [, report] = await this.readModuleReport({ projectId: scope.projectId, moduleId: scope.moduleId });
    const [, workspace] = await this.readWorkspaceRuns({
      workspaceId: scope.workspaceId,
      projectId: scope.projectId,
      testId: scope.testId,
      since: scope.testCreatedAt,
    });
    const [, compare] = await this.readCompare(scope.runId);
    return { report, workspaceRuns: workspace.rows, workspaceRunCount: workspace.runCount, compare };
  }

  @atc('BK-1974')
  async readReportIsolatedToProject(args: {
    projectId: string
    expected: { status: 200, automated: number, manual: number, rows: number } | { status: 404 }
  }): Promise<[APIResponse, RunReportPage | ErrorEnvelope]> {
    const { projectId, expected } = args;
    const [response, body] = await this.apiGET<RunReportPage | ErrorEnvelope>(this.reportPath(projectId));

    expect(response.status()).toBe(expected.status);
    if (expected.status === 200) {
      const page = body as RunReportPage;
      expect(page.totals.automated).toBe(expected.automated);
      expect(page.totals.manual).toBe(expected.manual);
      expect(page.items).toHaveLength(expected.rows);
      expect(page.scope.has_automated).toBe(expected.automated > 0);
    }
    else {
      const error = body as ErrorEnvelope;
      expect(error.error.code).toBe('not_found');
      expect(this.readReason(error)).toBe('not_found');
      expect(body).not.toHaveProperty('items');
      expect(body).not.toHaveProperty('totals');
      expect(body).not.toHaveProperty('scope');
    }
    return [response, body];
  }

  @atc('BK-1975')
  async readReportWithConsistentTotals(args: {
    projectId: string
    query: Record<string, string[]>
  }): Promise<[APIResponse, RunReportPage]> {
    const [response, body] = await this.apiGET<RunReportPage>(
      `${this.reportPath(args.projectId)}${this.toQueryString(args.query)}`,
    );

    expect(response.status()).toBe(200);
    const { totals, scope } = body;
    for (const count of [totals.passed, totals.failed, totals.manual, totals.automated]) {
      expect(typeof count).toBe('number');
    }
    expect(typeof scope.has_runs).toBe('boolean');
    expect(typeof scope.has_automated).toBe('boolean');
    expect(totals.manual + totals.automated).toBe(totals.passed + totals.failed);
    expect(totals).not.toHaveProperty('aborted');
    expect(totals).not.toHaveProperty('running');
    return [response, body];
  }

  @atc('BK-1982')
  async readReportWithScopedToken(args: {
    projectId: string
    hasAtcRead: boolean
    window?: ReportWindow
  }): Promise<[APIResponse, RunReportPage | ErrorEnvelope]> {
    const dates: Record<string, string[]> = args.window ? { date_to: [args.window.dateTo] } : {};
    const [response, body] = await this.apiGET<RunReportPage | ErrorEnvelope>(
      `${this.reportPath(args.projectId)}${this.toQueryString({ executor: ['agent'], ...dates })}`,
    );

    expect(response.status()).toBe(args.hasAtcRead ? 200 : 403);
    if (args.hasAtcRead) {
      const page = body as RunReportPage;
      expect(Array.isArray(page.items)).toBe(true);
      this.expectTotalsAndScope(page);
    }
    else {
      const error = body as ErrorEnvelope;
      expect(error.error.code).toBe('forbidden');
      expect(this.readReason(error)).toBe('missing_capability');
      expect(body).not.toHaveProperty('items');
      expect(body).not.toHaveProperty('totals');
      expect(body).not.toHaveProperty('scope');
    }
    return [response, body];
  }

  @atc('BK-2776')
  async refuseReportWithoutValidCredential(args: {
    projectId: string
    expectedMessage: string
  }): Promise<[APIResponse, ErrorEnvelope]> {
    const [response, body] = await this.apiGET<ErrorEnvelope>(this.reportPath(args.projectId));

    expect(response.status()).toBe(401);
    expect(body.error.code).toBe('unauthorized');
    expect(body.error.message).toBe(args.expectedMessage);
    for (const key of ['items', 'totals', 'scope', 'next_cursor']) {
      expect(body).not.toHaveProperty(key);
    }
    return [response, body];
  }

  @atc('BK-1983')
  async probeReportParameters(args: {
    projectId: string
    query: string
    expected: { status: 200 | 400 | 422, items?: number, nextCursor?: boolean }
  }): Promise<[APIResponse, RunReportPage | ErrorEnvelope]> {
    const { expected } = args;
    const [response, body] = await this.apiGET<RunReportPage | ErrorEnvelope>(
      `${this.reportPath(args.projectId)}?${args.query}`,
    );

    expect(response.status()).toBe(expected.status);
    if (expected.status === 200) {
      const page = body as RunReportPage;
      expect(Array.isArray(page.items)).toBe(true);
      this.expectTotalsAndScope(page);
      if (expected.items !== undefined) {
        expect(page.items).toHaveLength(expected.items);
      }
      if (expected.nextCursor === true) {
        expect(typeof page.next_cursor).toBe('string');
        expect(page.next_cursor?.length).toBeGreaterThan(0);
      }
      else if (expected.nextCursor === false) {
        expect(page.next_cursor).toBeNull();
      }
    }
    else {
      const error = body as ErrorEnvelope;
      expect(error.error.code).toBe(expected.status === 422 ? 'validation_failed' : 'bad_request');
      expect(JSON.stringify(error.error)).not.toMatch(DATABASE_ERROR_TEXT);
    }
    return [response, body];
  }

  @atc('BK-2158')
  async refuseRunFromArchivedTest(args: { testId: string, environmentId: string }): Promise<[APIResponse, ErrorEnvelope]> {
    const [response, body] = await this.apiPOST<ErrorEnvelope, StartRunBody>(
      '/v1/runs',
      { test_id: args.testId, environment_id: args.environmentId },
      { headers: { 'Idempotency-Key': randomUUID() } },
    );
    expect(response.status(), 'starting a Run from an archived Test is a conflict').toBe(409);
    expect(body.error.code).toBe('conflict');
    expect(this.readReason(body), 'the refusal names the archived Test').toBe(TEST_LIFECYCLE.archivedReason);
    return [response, body];
  }

  @atc('BK-2178')
  async holdRunReadsAfterArchive(args: { baseline: RunReadsBaseline, scope: RunReadsScope }): Promise<[APIResponse, RunReadsBaseline]> {
    const { baseline, scope } = args;
    const after = await this.captureRunReads(scope);
    expect(after.report.totals, 'the runs report totals of the Test module equal their baseline').toEqual(baseline.report.totals);
    expect(after.report.items, 'every runs report row of the Test module equals its baseline').toEqual(baseline.report.items);
    expect(after.workspaceRuns, 'the workspace runs index rows of the Test equal their baseline').toEqual(baseline.workspaceRuns);
    expect(after.compare, 'the comparison of the latest Run equals its baseline').toEqual(baseline.compare);
    expect(after.workspaceRunCount, 'the workspace run count has not dropped below its baseline').toBeGreaterThanOrEqual(baseline.workspaceRunCount);
    const [response] = await this.apiGET<RunResponse>(`/v1/runs/${scope.runId}`);
    expect(response.status(), 'the Run of the archived Test still resolves').toBe(200);
    return [response, after];
  }

  @atc('BK-2883')
  async readJunitWithRunStructure(args: { runId: string, expected: JunitStructureExpectation }): Promise<[APIResponse, string]> {
    const { expected } = args;
    const [response, xml] = await this.getJunit({ runId: args.runId });

    expect(response.status()).toBe(200);
    const parsed = parseJunit(xml);
    expect(parsed.suites, 'the file holds exactly one testsuite').toBe(1);
    expect(parsed.suite.name, 'the testsuite is named after the Test').toBe(expected.testTitle);
    expect(parsed.cases.map(testcase => testcase.name), 'one testcase per chain position, named after its ATC, in chain order').toEqual(expected.atcTitles);
    for (const testcase of parsed.cases) {
      expect(testcase.classname, 'every testcase carries the Test title as classname').toBe(expected.testTitle);
      expect(testcase.time, 'no testcase carries a time').toBeUndefined();
    }
    expect(parsed.suite.tests).toBe(String(expected.atcTitles.length));
    expect(parsed.suite.errors).toBe('0');
    expect(parsed.suite.timestamp, 'the timestamp is UTC, to the second, with a trailing Z').toBe(`${expected.startedAt.slice(0, 19)}Z`);
    expect(expected.finishedAt, 'a closed Run has a finish time').not.toBeNull();
    const seconds = (Date.parse(expected.finishedAt as string) - Date.parse(expected.startedAt)) / 1000;
    expect(parsed.suite.time, 'the time is a whole number of seconds').toMatch(/^\d+$/);
    expect(Number(parsed.suite.time)).toBeGreaterThanOrEqual(Math.floor(seconds));
    expect(Number(parsed.suite.time)).toBeLessThanOrEqual(Math.ceil(seconds));
    expect(parsed.properties, 'the suite properties are exactly the bunkai.* ones the Run has').toEqual(expected.properties);
    return [response, xml];
  }

  @atc('BK-2884')
  async readJunitWithStepVerdicts(args: { runId: string, expected: JunitVerdictExpectation }): Promise<[APIResponse, string]> {
    const { expected } = args;
    const [response, xml] = await this.getJunit({ runId: args.runId });

    expect(response.status()).toBe(200);
    expect(isWellFormed(xml)).toBe(true);
    const parsed = parseJunit(xml);
    expect(parsed.suites).toBe(1);
    expect(parsed.cases, 'one testcase per chain position').toHaveLength(expected.cases.length);
    expected.cases.forEach((wanted, index) => {
      const found = parsed.cases[index];
      if (wanted.kind === 'passed') {
        expect(found.children, `testcase ${index + 1} is plain`).toEqual([]);
      }
      else if (wanted.kind === 'failure') {
        expect(found.children, `testcase ${index + 1} holds one failure and nothing else`).toEqual(['failure']);
        expect(found.failure?.split('\n'), `testcase ${index + 1} lists one line per failed step`).toEqual(wanted.lines);
      }
      else {
        expect(found.children, `testcase ${index + 1} holds one skipped and nothing else`).toEqual(['skipped']);
        expect(found.skipped).toBe(wanted.message);
      }
    });
    expect(parsed.suite.tests).toBe(String(expected.totals.tests));
    expect(parsed.suite.failures).toBe(String(expected.totals.failures));
    expect(parsed.suite.skipped).toBe(String(expected.totals.skipped));
    expect(parsed.suite.errors).toBe('0');
    expect(parsed.cases.some(testcase => testcase.children.includes('error')), 'the file holds no error element').toBe(false);
    return [response, xml];
  }

  @atc('BK-2891')
  async readJunitWithEscapedText(args: { runId: string, expected: JunitTextExpectation }): Promise<[APIResponse, string]> {
    const { expected } = args;
    const [response, xml] = await this.getJunit({ runId: args.runId });

    expect(response.status()).toBe(200);
    expect(isWellFormed(xml), 'the file is well-formed XML').toBe(true);
    expect(xml).not.toContain('<![CDATA[');
    expect(xml).not.toContain('<!DOCTYPE');
    expect(xml, 'the failure message is written as the attribute escapes it').toContain(expected.rawFragment);
    for (const forbidden of expected.forbiddenRaw) {
      expect(xml, `the raw ${JSON.stringify(forbidden)} is never written`).not.toContain(forbidden);
    }
    const failing = parseJunit(xml).cases.filter(testcase => testcase.failure !== undefined);
    expect(failing, 'exactly one testcase fails').toHaveLength(1);
    expect(failing[0].failure).toBe(expected.failureText);
    return [response, xml];
  }

  @atc('BK-2895')
  async readJunitWithoutPrivateData(args: { runId: string, forbidden: string[] }): Promise<[APIResponse, string]> {
    const [response, xml] = await this.getJunit({ runId: args.runId });

    expect(response.status()).toBe(200);
    const headers = JSON.stringify(response.headers());
    expect(xml.toLowerCase(), 'the word evidence never appears in the file').not.toContain('evidence');
    for (const value of args.forbidden) {
      expect(xml, 'the value is not in the file').not.toContain(value);
      expect(headers, 'the value is not in the file name or any response header').not.toContain(value);
    }
    return [response, xml];
  }

  @atc('BK-2896')
  async readJunitAsAllowedCaller(args: { runId: string, expectedFilename: string }): Promise<[APIResponse, string]> {
    const [response, xml] = await this.getJunit({ runId: args.runId });

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe(JUNIT_REPORT.contentType);
    expect(response.headers()['content-disposition']).toBe(`attachment; filename="${args.expectedFilename}"`);
    expect(response.headers()['cache-control']).toBe(JUNIT_REPORT.cacheControl);
    expect(parseJunit(xml).properties['bunkai.run_id'], 'the file is the report of the requested Run').toBe(args.runId);
    return [response, xml];
  }

  @atc('BK-2897')
  async refuseJunitToCaller(args: {
    runId: string
    expected: { status: 401 | 403 | 404, code: string, reason?: string }
  }): Promise<[APIResponse, ErrorEnvelope]> {
    const { expected } = args;
    const [response, body] = await this.apiGET<ErrorEnvelope>(`/v1/runs/${args.runId}/junit`);

    expect(response.status()).toBe(expected.status);
    expect(body.error.code).toBe(expected.code);
    if (expected.reason !== undefined) {
      expect(this.readReason(body)).toBe(expected.reason);
    }
    for (const key of ['run', 'atcs', 'items']) {
      expect(body, `the refusal carries no ${key}`).not.toHaveProperty(key);
    }
    expect(await response.text(), 'the refusal carries no report').not.toContain('<testsuite');
    return [response, body];
  }

  @atc('BK-2904')
  async roundTripJunitThroughUpload(args: {
    runId: string
    testId: string
    environmentName: string
    expected: { verdict: 'passed' | 'failed', entryCount: number }
  }): Promise<[APIResponse, RunUploadResponse]> {
    const { expected } = args;
    const [download, xml] = await this.getJunit({ runId: args.runId });
    expect(download.status()).toBe(200);

    const [response, body] = await this.postUpload({ testId: args.testId, environmentName: args.environmentName, xml });

    expect(response.status(), 'the downloaded file is accepted by Upload CI results').toBe(201);
    expect(body.run.report?.entry_count, 'one entry per chain position').toBe(expected.entryCount);
    expect(body.run.report?.unmapped_count, 'every testcase maps to a chain step').toBe(0);
    const recorded = body.run.atcs.flatMap(chained => chained.steps);
    expect(recorded.filter(recordedStep => recordedStep.status === 'pending'), 'no step is left pending').toEqual([]);
    expect(body.run.executor_mode).toBe('ci');
    expect(body.run.id, 'the upload creates a new Run').not.toBe(args.runId);
    expect(body.run.test_id).toBe(args.testId);
    expect(body.run.status).toBe(expected.verdict);
    return [response, body];
  }
}
