# Test Automation Plan: BK-2785

> Ticket: BK-2785 — TMS-Run Reporting | Download a closed Run as a JUnit XML report
> Type: e2e (2 TCs, UI with a seeded Run) + integration (7 TCs, API only)
> Sprint: n/a (regression automation of a QA-tested Story)
> Created: 2026-12-02
> Status: draft for approval (Phase 1)
> Code rule: no comments in code (Critical Rule #18). Only toolchain directives and one-line WHY a reader would get wrong. Endpoints, testids, literal tables and expected values live in this plan and the `atc/*.md` files, not in the code.

## 1. Ticket Summary

- What to test: the nine signed Candidates BK-2877, BK-2880, BK-2883, BK-2884, BK-2891, BK-2895, BK-2896, BK-2897, BK-2904 (spec.md).
- Acceptance criteria covered: AC1, AC2 (button), AC3 (name and toast), AC4, AC8 (structure, suite attributes, properties), AC5, AC6, AC7 (verdict, counts, failure lines), AC10 (text safety), AC8.1 (no personal or evidence data), AC16 (readers, headers), AC17 (refusals), AC11, AC12 (round trip).
- Endpoint under test: `GET /api/v1/runs/{id}/junit` (cookie session or Bearer `atc:read`). 200 body is the file (`application/xml; charset=utf-8`, `Content-Disposition: attachment; filename="<slug>-run-<id8>-junit.xml"`, `Cache-Control: private, no-store`); errors are the JSON `ErrorEnvelope` (400 malformed id, 401, 403 `missing_capability`, 404 `not_found` identical for missing, foreign and invisible Runs, 409 `run_not_closed`, 413 `run_report_too_large`). Only 200, 401, 403 and 404 are asserted (the rest are Deferred TCs).
- Second endpoint (round trip): `POST /api/v1/runs/uploads?test_id=&environment=` (BK-226, cookie session or `run:execute` PAT bound to a workspace, body = the XML, `Content-Type: application/xml`). 201 `{ run }` with `run.status`, `run.executor_mode`, `run.report { file_name, entry_count, unmapped_count, unmapped[] }` and `run.atcs[].steps[].status`.
- Seeding endpoints (already in `RunsApi`): `POST /v1/runs` (`executor_mode` human, agent or ci for PAT callers, BK-1995 CI fields `branch`, `commit`, `pipeline_name`, `pipeline_url`), `POST /v1/runs/{id}/steps/{stepId}/mark` (`status` passed, failed or blocked, `note`, `evidence_url`), `POST /v1/runs/{id}/finish`, `POST /v1/runs/{id}/abort`, `POST /v1/runs/submissions` (BK-222, `evidence_urls`).
- Screen under test: `/projects/{projectSlug}/runs/{runId}` (`RunnerView`, button `DownloadJunitButton`).
- Code evidence (read-only, `origin/staging` of `../upex-bunkai-tms`; the checked-out branch is behind): `app/api/v1/runs/[id]/junit/{route,response}.ts` (`requires: ['atc:read']`, `junitResponse` headers, `buildJunitDownload`), `lib/runs/junit-export.ts` (`testcaseResult`, `renderJunitReport`, `attribute` escaping, `stripNonXml`, `junitReportFilename`, `toJunitExportRun` allowlist), `components/runs/DownloadJunitButton.tsx` (testid `runner-download-junit-button`, toast "JUnit XML report downloaded" with "Saved as <file>."), `components/runs/RunnerView.tsx` (button rendered right after `runner-compare-button`, only on closed Runs), `app/api/v1/runs/uploads/route.ts`, `lib/runs/ci-upload-service.ts`.
- Types: `api/openapi-types.ts` holds `RunCreateBody` (with `executor_mode` and the CI fields), `RunStepMarkBody` (`note`, `evidence_url`), `RunFinishBody`, `RunAbortBody`, `RunSubmissionBody`, `ErrorEnvelope`, the Run schema with `executor_name`, `executor_user_id`, `evidence_urls`, `started_at`, `finished_at`. It does NOT hold `GET /runs/{id}/junit` or `POST /runs/uploads` (stale): `bun run api:sync` is the first Phase 2 step (not run by this plan). New facade types go in `api/schemas/runs.types.ts`.
- Dependencies (other tickets): BK-226 (round trip only; endpoint deployed on staging, Jira status Ready For QA), BK-222 (one row of BK-2895), BK-1995 (CI context on `POST /runs`).

## 2. Architecture Decisions

> ADR promotion check (adr-doctrine section 1): nothing here passes the three gates; every decision is ticket-local.

### Component Strategy

Manifest check (`kata-manifest.json`, generated 2026-11-29): api components ActivityApi, AtcsApi, AuthApi, BugApi, DisplayNameApi, InviteApi, PlansApi, RunsApi, SearchApi, StructureApi, TestsApi, WorkspaceApi; ui AccountPage, AtcDetailPage, LoginPage, MembersPage, PlanFiguresPage, RunDetailPage, RunsReportPage, TestDetailPage, TestsListPage, TraceabilityPage; steps DisplayNameSteps, MemberRemovalSteps, OfferSurfaceSteps, RunFixtureSteps, TestLifecycleSteps, TestSeedSteps. None of the nine ATC ids (BK-2877, BK-2880, BK-2883, BK-2884, BK-2891, BK-2895, BK-2896, BK-2897, BK-2904) exists in `atcs[].id`. No component for a JUnit export exists, and none is needed: the route is a read of the Run resource.

| Decision | Value | Rationale |
|----------|-------|-----------|
| D1 Components | New: none. Extended: `RunsApi` (7 ATCs and helpers), `RunDetailPage` (2 ATCs), `RunFixtureSteps` (`mintBearer` gains `name`), `TestSeedSteps` (`seedIsolatedModule` gains `stepCounts`, new `seedClosedRun` and `seedSubmittedRun`), `DataFactory` (`createAtcPayload` gains `stepCount`, new `createPatName`, `createEvidenceUrl`, `createPipelineUrl`). Reused unchanged: `TestLifecycleSteps`, `AtcsApi`, `TestsApi`, `StructureApi`, `AuthApi` | One component per resource (KATA layer 3). The export is a read of a Run, so `RunsApi` owns it; the page button belongs to the page that renders it, `RunDetailPage` |
| D2 Run data policy | Generate per test through the Test Lifecycle arena: Discover the workspace `QA Kata Test Lifecycle`, Project `kata-bk596` and environment `kata-bk596-env` (`TestLifecycleSteps.openMemberArena`), Generate the module, story, criterion and ATCs once per file (`beforeAll`, 1, 2 and 3 steps), Generate a Test and a closed Run per row | The Gherkin Variables say "create a Project, never reuse a shared fixture Project". The arena Project is the repo's own Discover-or-create fixture (BK-596) and creating a Project per test is blocked by the plan limit (`project_limit_reached`, recorded in BK-225 D2). Open question O5 asks to confirm. Cost: Runs cannot be deleted, so closed Runs accumulate in `kata-bk596` (same as BK-2147) |
| D3 Credentials | Member cookie session (`config.auth.roleStatePath('member')`) seeds manual Runs, reads and uploads. A workspace-bound PAT with `run:execute` (named `DataFactory.createPatName()`, 1 day) is minted by the Member session through `RunFixtureSteps.mintBearer` to start and close agent and CI Runs. A workspace-bound PAT with `atc:read` is minted the same way for the PAT reader. Viewer cookie session through `TestLifecycleSteps.openScopedSession`. All PATs revoked by `RunFixtureSteps.teardown` | `POST /tokens` is cookie-only; a cookie `POST /runs` is always `human`, so agent and CI Runs need a PAT. A unique token name is also what makes the BK-2895 leak check meaningful (the name appears nowhere else) |
| D4 Project config | No change to `playwright.config.ts`: the five files live under `tests/integration/runs/report/` and `tests/e2e/runs/report/`, already owned by `integration-roles`, `e2e-roles` and the two `smoke-roles-*` projects (and ignored by the plain projects through `ROLE_SPECS`). Alternative rejected: a new `runs/junit/` folder, which needs the glob added in 6 places of the config | The role state files only exist in the role projects (staging only) |
| D5 XML parsing | `tests/utils/junitReport.ts` wraps `fast-xml-parser` (`XMLValidator.validate` for well-formedness, `XMLParser` with `ignoreAttributes: false`, `attributeNamePrefix: ''`, `parseAttributeValue: false`, `isArray` for `testcase` and `property`). Escaping, CDATA and DOCTYPE claims are asserted on the raw bytes with string checks, structure and verdicts on the parsed form. The library is already installed transitively (allure, 5.11.2) and is the one the product itself uses to read the same files. Adding it as an explicit devDependency is open question O1 (not added by this plan) | Bun has no DOM parser; the file is well-formedness-critical (BK-2891), so a real parser is needed. A small unit test (`tests/utils/junitReport.test.ts`, `bun test`) pins the helper against a canned file, including that `&#10;`, `&#9;` and `&#13;` decode back |
| D6 Reading the XML body | `RunsApi.getJunit` calls the protected `apiGET` (which tries JSON and returns `{}` for XML) and then reads `await response.text()` (Playwright caches the body). If that does not hold on staging, the fallback is a `protected apiGETText` in `ApiBase` (framework change, flagged O6). Allure attaches `{}` for the 200 body: the helper attaches the XML text itself with a `@step` | Keeps the six HTTP helpers `protected` (layer boundary) |
| D7 Setup mutations | Provisioning calls (`startRun`, `markStep`, `finishRun`, `abortRun`, `submitRun`, `mintBearer`, `seedClosedRun`) are `@step` helpers or Steps methods, not `@atc`: no signed TC owns them | Preconditions, not business outcomes under test |
| D8 TC7 CI row | The CI Run (branch, commit, pipeline name and URL) is started with `POST /v1/runs` and a `ci` PAT (BK-1995 fields), not through Upload CI results as the TC Variables suggest. The properties asserted are identical; BK-2883 gets no BK-226 dependency | Keeps the BK-226 risk confined to BK-2904 |
| D9 TC19 data | The Gherkin precondition (one Run with `executor_name`, `executor_user_id`, Run `evidence_urls` and a step `evidence_url`) is not reachable: Run-level `evidence_urls` only exist on Runs created by `POST /runs/submissions` (whose steps carry no evidence link), and a step `evidence_url` only on a marked Run. Two Runs are seeded: Run A (agent PAT Run, a step marked with an evidence URL: covers executor_name, executor_user_id, step evidence) and Run B (a submission with `evidence_urls`: covers Run evidence). Each Examples row asserts against the Run that holds its value. Open question O2 | Coverage of the four leak paths is preserved row by row |
| D10 Test title | `test('BK-<TC key>: should ...')` and `describe('BK-2785: ...')`, as every existing file (for example BK-1982, BK-2161) | The TC key prefix is what ties a result to its TMS Test; open question O3 notes the briefing example used the Story key |
| Fixture | `{ test }` for the e2e file (UI action plus Steps-seeded Runs); the integration files use `{ api }` as the API-only fixture and `playwright` in `beforeAll` to open the sessions through the Steps | Fixture selection rule |
| Waits | `page.waitForEvent('download')` around the click, `expect(locator)` web-first assertions for the toast. No `waitForTimeout`, no retries | Conditions, never timeouts |
| Params | Max 2 positional parameters; 3 or more go in an object. Import aliases only (`@api/...`, `@ui/...`, `@steps/...`, `@schemas/...`, `@data/...`, `@utils/...`, `@variables`, `@TestFixture`) | typescript-patterns section 1 and 8 |

### [E2E ONLY] UI Elements (`RunDetailPage`, route `/projects/{slug}/runs/{runId}`)

Locators inline in the ATC (each used by one ATC); the page's existing `goto` step is reused.

| Element | Locator Strategy | Locator Value |
|---------|------------------|---------------|
| Run page ready | testid | `runner-view`, `runner-title` (already waited by `goto`) |
| Compare button | testid | `runner-compare-button` (text "Compare with previous run") |
| Download button | testid | `runner-download-junit-button` (text "Download JUnit XML", `aria-busy`, `disabled` while downloading) |
| Placement | xpath on the compare button | `following-sibling::*[1]` must be the download button (the code renders them adjacent) |
| Toast | text | "JUnit XML report downloaded" and "Saved as <file>." (sonner; confirm the container with a `/playwright-cli` snapshot at Code time) |
| Download event | Playwright | `page.waitForEvent('download')`, `download.suggestedFilename()` |

### [INTEGRATION ONLY] API Details

| Aspect | Value |
|--------|-------|
| Endpoint(s) | Under test: `GET /v1/runs/{id}/junit`, `POST /v1/runs/uploads`. Setup: `POST /v1/runs`, `/runs/{id}/steps/{stepId}/mark`, `/runs/{id}/finish`, `/runs/{id}/abort`, `POST /v1/runs/submissions`, `GET /v1/runs/{id}` (oracle for `started_at`, `finished_at`, `executor_name`, `executor_user_id`, `evidence_urls`), `POST /v1/tokens`, `DELETE /v1/tokens/{id}`, `POST /v1/tests`, `POST /v1/atcs`, module and story creation. Paths are relative to `config.apiUrl`, which already ends in `/api` |
| OpenAPI Type(s) | `RunCreateBody`, `RunStepMarkBody`, `RunFinishBody`, `RunAbortBody`, `RunSubmissionBody`, `RunResponse`, `StartRunResponse`, `ErrorEnvelope`, `CreateTokenBody`, plus the regenerated upload response (`paths['/api/v1/runs/uploads']`); facade additions in `api/schemas/runs.types.ts` (`RunUploadResponse`) and `tests.types.ts` |
| Auth Required | Yes. Member cookie (seed, read, upload), viewer cookie (read), PAT `atc:read` (read), PAT `run:execute` (seed agent and CI Runs, and the wrong-scope refusal), anonymous context (401), foreign Member session and PAT (404) |
| Return Pattern | GET `[APIResponse, TBody]` (the XML ATCs return `[APIResponse, string]`); POST `[APIResponse, TBody, TPayload]`; UI ATCs return `void` |

## 3. ATC Registry

### Existing ATCs (Reuse)

| ATC ID | Component | Method | Description |
|--------|-----------|--------|-------------|
| (none) | | | No existing ATC covers the JUnit export. Reused as setup only: `RunsApi.startRun`, `markStep`, `finishRun`, `abortRun` (extended), `TestsApi.createTest`, `AtcsApi.createAtc`, `AuthApi.provisionToken`, `RunDetailPage.goto` |

### New ATCs (Create)

| ATC ID | Component | Method | Description |
|--------|-----------|--------|-------------|
| BK-2877 | `RunDetailPage` (UI) | `expectDownloadOfferedAfterCompare(args: { projectSlug: string, workspaceId: string, runId: string })` | Open the Run page of a closed Run; assert exactly one `runner-download-junit-button` with the text "Download JUnit XML", right after `runner-compare-button` ("Compare with previous run") |
| BK-2880 | `RunDetailPage` (UI) | `downloadReportAndConfirmByName(args: { projectSlug: string, workspaceId: string, runId: string, expectedFilename: string, attempts: number })` | Open the Run page, choose Download JUnit XML `attempts` times; each time assert the saved file name equals `expectedFilename` and the toast names it; assert all attempts saved the same name |
| BK-2883 | `RunsApi` (API) | `readJunitWithRunStructure(args: { runId: string, expected: JunitStructureExpectation })` | Download as the PAT reader; assert 200, one testsuite named after the Test, one testcase per chain position in order with name = ATC title and classname = Test title, `tests`, `errors="0"`, timestamp (UTC, second, Z) and whole-second `time` against the Run JSON, no testcase `time`, and the suite properties are exactly the expected set |
| BK-2884 | `RunsApi` (API) | `readJunitWithStepVerdicts(args: { runId: string, expected: JunitVerdictExpectation })` | Download as the PAT reader; assert each testcase result (plain, failure with its lines, skipped Blocked or Not run), the suite counts and that no `error` element exists (atc/BK-2884-read-junit-with-step-verdicts.md) |
| BK-2891 | `RunsApi` (API) | `readJunitWithEscapedText(args: { runId: string, expected: JunitTextExpectation })` | Download; assert well-formed XML, no CDATA, the raw entity-escaped fragment present, forbidden raw bytes absent, parsed failure text equal to the expected cleaned text (atc/BK-2891-read-junit-with-escaped-text.md) |
| BK-2895 | `RunsApi` (API) | `readJunitWithoutPrivateData(args: { runId: string, forbidden: string[] })` | Download; assert 200 and that no forbidden value appears in the body bytes, the `Content-Disposition` header or any other response header |
| BK-2896 | `RunsApi` (API) | `readJunitAsAllowedCaller(args: { runId: string, expectedFilename: string })` | Download with the fixture's credential (viewer session or Bearer PAT); assert 200, `Content-Type` `application/xml; charset=utf-8`, `Content-Disposition` attachment with `expectedFilename`, `Cache-Control` `private, no-store`, and the body carries the Run (`bunkai.run_id`) |
| BK-2897 | `RunsApi` (API) | `refuseJunitToCaller(args: { runId: string, expected: { status: 401 \| 403 \| 404, code: string, reason?: string } })` | Request the report with the fixture's credential; assert the status, `error.code` (and `details.reason` for 403), and that the body holds no Run data (no `run`, `atcs`, `items`, no XML). Returns the envelope so the test compares the three 404 bodies |
| BK-2904 | `RunsApi` (API) | `roundTripJunitThroughUpload(args: { runId: string, testId: string, environmentName: string, expected: { verdict: 'passed' \| 'failed', entryCount: number } })` | Download the closed Run, upload the exact bytes to the same Test; assert 201, `report.entry_count` = chain length, `report.unmapped_count` = 0, no step left `pending`, the new Run is `ci`, a new id, same Test, and its status equals `expected.verdict` (atc/BK-2904-round-trip-junit-through-upload.md) |

Convention note: BK-2883, BK-2884, BK-2891, BK-2895, BK-2896 and BK-2897 each cover several Examples rows through one method with a data argument (the BK-1665 and BK-225 pattern): the manifest forbids two methods with one `@atc` id, and rows differ in data or caller, not in the action. BK-2897 has outcomes that differ (401, 403, 404), so it is the same literal-discriminated argument as BK-225's BK-1974 (BK-225 open question O1).

### New Helpers (No @atc)

| Component | Method | Returns | Description |
|-----------|--------|---------|-------------|
| `RunsApi` | `getJunit(args: { runId: string })` | `[APIResponse, string]` | Plain download for the ATCs; reads the XML as text (D6) |
| `RunsApi` | `getRun(runId: string)` | `[APIResponse, RunResponse]` | Oracle for `started_at`, `finished_at`, `executor_name`, `executor_user_id`, `evidence_urls` and the step ids |
| `RunsApi` | `startRun` (extended) | `[APIResponse, StartRunResponse]` | Gains optional `executorMode` and `ci: { branch, commit, pipelineName, pipelineUrl }`; existing callers unchanged |
| `RunsApi` | `markStep` (extended) | `[APIResponse, MarkStepResponse]` | Gains optional `note` and `evidenceUrl`; existing callers unchanged |
| `RunsApi` | `submitRun(args: { testId: string, environment: string, verdict: 'passed' \| 'failed', results: ('pass' \| 'fail' \| 'block')[], evidenceUrls: string[] })` | `[APIResponse, RunResponse]` | `POST /v1/runs/submissions`, one result per chain position (D9) |
| `RunsApi` | `postUpload(args: { testId: string, environmentName: string, xml: string })` | `[APIResponse, RunUploadResponse]` | `POST /v1/runs/uploads` with the XML as the raw body and `Content-Type: application/xml`; used inside BK-2904 |
| `TestSeedSteps` (Steps) | `seedClosedRun(args: { api: ApiFixture, arena: TestLifecycleArena, recipe: ClosedRunRecipe })` | `Promise<SeededClosedRun>` | The shared chain "seed a closed Run with a given step outcome mix" (section 4) |
| `TestSeedSteps` (Steps) | `seedSubmittedRun(args: { api: ApiFixture, arena: TestLifecycleArena, evidenceUrls: string[] })` | `Promise<SeededClosedRun>` | A one-ATC Test and a CI submission with Run-level evidence URLs (BK-2895 row 3) |
| `TestSeedSteps` (Steps) | `seedIsolatedModule` (extended) | `IsolatedArena` | Gains `stepCounts?: number[]`: one ATC per entry with that many steps; `atcCount` stays as is |
| `RunFixtureSteps` (Steps) | `mintBearer` (extended) | `ApiFixture` | Gains optional `name` (default stays `kata-bk225-fixture`) |
| `tests/utils/junitReport.ts` | `parseJunit(xml)`, `isWellFormed(xml)` | `ParsedJunit`, `boolean` | XML helpers (D5); not a KATA component, no `@atc` |

## 4. Test Data Strategy

Classification (Discover / Modify / Generate, `test-data-management.md`): nothing is Modified.

| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Workspace, Project, environment, memberships (member, viewer, admin) | Discover (create-if-missing, fixed names, BK-596) | `TestLifecycleSteps.openMemberArena` | `beforeAll` | none (long-lived fixture) |
| Second workspace `QA Kata BK-596` (member-owned) with its Project | Discover | `TestLifecycleSteps.openForeignArena` | `beforeAll` of `guardJunitAccess` | none |
| Module, story, criterion, ATCs with 1, 2, 3 steps | Generate | `TestSeedSteps.seedIsolatedModule({ stepCounts })` | `beforeAll` | module archived by `seeds.teardown()` |
| Test (chain of ATC ids) and its closed Run per row | Generate | `TestSeedSteps.seedClosedRun` | inside each test | Test archived by `seeds.teardown()`; the Run is closed by the recipe and cannot be deleted (accepted residue, as BK-2147). The Run is dropped from the abort list once closed, so teardown makes no calls for it |
| PATs (`run:execute`, `atc:read`) | Generate | `RunFixtureSteps.mintBearer({ owner: member.api, workspaceId, scopes, name })` | `beforeAll` | `RunFixtureSteps.teardown()` revokes them |
| Unique token name, evidence URLs, pipeline URL | Generate | `DataFactory.createPatName()`, `createEvidenceUrl()`, `createPipelineUrl()` | inside each test | none |

`seedClosedRun` contract (new types in `tests/data/types.ts`):

```typescript
type StepMark = { status: 'passed' | 'failed' | 'blocked' | 'pending', note?: string, evidenceUrl?: string };
interface ClosedRunRecipe {
  atcIds: string[]
  steps: StepMark[][]
  close: { kind: 'finish', verdict: 'passed' | 'failed' } | { kind: 'abort', reason: string }
  executor?: { mode: 'agent' | 'ci', ci?: { branch: string, commit: string, pipelineName: string, pipelineUrl: string } }
}
interface SeededClosedRun {
  runId: string
  testId: string
  testTitle: string
  atcTitles: string[]
  environmentId: string
  environmentName: string
  projectSlug: string
  workspaceId: string
}
```

`steps[i]` marks the steps of chain position `i + 1` in order (`pending` = never marked). When `executor` is set the `api` argument must be a Bearer fixture holding `run:execute` (a cookie `POST /runs` is always `human`). `seedClosedRun` creates the Test (`seedTest` with `atcIds`), ensures the environment, starts the Run, marks the steps, closes it, adopts the Test for teardown, and returns the Test title and ATC titles read from the Run (`started.run.test_title`, `atcs[].atc_title`) so ATCs compare against what was seeded, never against the export.

Literal tables per TC are in the ATC specs (BK-2884, BK-2891, BK-2904) and in section 5 (the others). Titles are generated (`DataFactory.createTestTitle`, `createIsolatedName`), so the Gherkin names ("Pay with card", "Confirm payment") are descriptive only; the ATCs compare against the seeded titles.

### DataFactory additions / Constants additions

`DataFactory`: `createAtcPayload` gains optional `stepCount` (default 2, so existing callers are unchanged), `createPatName()` (`kata-bk2785-<random>`), `createEvidenceUrl()` (`https://evidence.example.test/<uuid>`), `createPipelineUrl()` (`https://ci.example.test/pipelines/<uuid>`). `tests/data/constants.ts`: `JUNIT_REPORT` (`contentType: 'application/xml; charset=utf-8'`, `cacheControl: 'private, no-store'`, `toastTitle: 'JUnit XML report downloaded'`, `buttonLabel: 'Download JUnit XML'`). `tests/data/types.ts`: `StepMark`, `ClosedRunRecipe`, `SeededClosedRun`, `JunitStructureExpectation`, `JunitVerdictExpectation`, `JunitTextExpectation`, `ParsedJunit`.

## 5. Test Scenarios

All integration files: `describe('BK-2785: ...')`, `beforeAll` opens the sessions and seeds the module; `afterAll` runs `seeds.teardown()` then `steps.release()` and `fixtureSteps.teardown()` collecting errors into one `AggregateError` (the BK-596 pattern). Tags `{ tag: ['@high', '@regression'] }`. `test.slow()` where a test seeds 3 or more Runs.

### File: tests/integration/runs/report/guardJunitAccess.test.ts
Fixture: `{ api }` + `playwright`

#### Scenario 1..2: allowed callers (BK-2896)
Test: "BK-2896: should answer 200 with application/xml, attachment and private no-store when <caller> downloads a closed Run" (loop: viewer session, Bearer PAT with `atc:read`)
Preconditions: one closed Run seeded once by the Member (chain of one ATC, manual Run); viewer session scoped to the arena workspace; `atc:read` PAT bound to the arena workspace.
ATCs called: `runs.readJunitAsAllowedCaller({ runId, expectedFilename })` on the viewer fixture, then on the Bearer fixture. `expectedFilename` = `kata-bk596-run-<first 8 of runId>-junit.xml` (slug from the arena Project, id from the seed).
Test-level assertions: none beyond the ATC.

#### Scenario 1..5: refusal matrix (BK-2897)
Test: "BK-2897: should answer <answer> and return no Run data when <caller> asks for <run> given a closed Run" (loop over the 5 rows)
Rows (literal): signed out, closed Run: 401 `unauthorized`; PAT `run:execute` only, closed Run: 403 `forbidden`, reason `missing_capability`; viewer session (a Member of another workspace), closed Run of the second workspace: 404 `not_found`; `atc:read` PAT bound to the arena workspace, closed Run of the second workspace: 404 `not_found`; `atc:read` PAT bound to the arena workspace, a random UUID: 404 `not_found`.
Preconditions: closed Run A in the arena workspace (Member seed), closed Run B in the second workspace (`openForeignArena` seed), `crypto.randomUUID()` for the missing id; credentials as in D3 (anonymous context from `RunFixtureSteps.openAnonymousApi`).
ATCs called: `runs.refuseJunitToCaller({ runId, expected })` per row on the row's fixture.
Test-level assertions: the three 404 envelopes are equal after dropping `error.request_id` (same body for foreign and missing). The 401 message and the 403 message are not asserted (copy is not part of the signed TC; `code` and `reason` are).
Teardown: tokens revoked, contexts disposed, Tests archived.

### File: tests/integration/runs/report/guardJunitFileContent.test.ts
Fixture: `{ api }` + `playwright`

#### Scenario 1..7: text safety (BK-2891)
Test: "BK-2891: should <outcome> when a failed step note holds <input> given a closed Run" (loop over the 7 rows; literal table in the ATC spec)
Preconditions: per row a Run whose single ATC step 1 is marked `failed` with the row's note, closed `failed`; `atc:read` PAT.
ATCs called: `runs.readJunitWithEscapedText({ runId, expected })`.
Test-level assertions: none beyond the ATC (the data table is the test).

#### Scenario 1..4: no personal or evidence data (BK-2895)
Test: "BK-2895: should write <value> nowhere in the file, its name or its headers given a closed Run that carries it" (loop over the 4 rows)
Rows (literal): the `executor_name` (Run A), the `executor_user_id` (Run A), an evidence URL of the Run (Run B, submission), the `evidence_url` of a step (Run A).
Preconditions: Run A = agent Run started with the `run:execute` PAT named `createPatName()`, one step marked `passed` with `createEvidenceUrl()`, closed `passed`; Run B = `seedSubmittedRun` with a unique evidence URL. Both Runs are read as JSON through `runs.getRun` first (the oracle): the test asserts the sensitive value is present in the Run JSON (`executor_name`, `executor_user_id` non-null, `evidence_urls` contains the URL, the step carries its link), so a leak cannot hide behind an empty value.
ATCs called: `runs.readJunitWithoutPrivateData({ runId, forbidden: [value] })`.
Test-level assertions: the precondition proof above.

### File: tests/integration/runs/report/readJunitFileStructure.test.ts
Fixture: `{ api }` + `playwright`

#### Scenario 1..4: structure (BK-2883)
Test: "BK-2883: should write one testcase per chain position in chain order and only the bunkai.* properties the Run has given a <status> <executor> Run" (loop over the 4 rows)
Rows (literal): passed manual, chain of 1 ATC, properties run_id, status, executor_mode, environment; passed manual, chain of 3 ATCs, same properties; aborted agent, chain of 3, reason "Build cancelled", properties plus abort_reason; failed CI, chain of 3 (one failing), branch `main`, commit `abc1234def`, pipeline name `bunkai-ci`, pipeline URL `createPipelineUrl()`, properties plus branch, commit, pipeline_name, pipeline_url.
ATCs called: `runs.readJunitWithRunStructure({ runId, expected })`; `expected.properties` carries the literal values (the Run id and environment name come from the seed).
Test-level assertions: none beyond the ATC.

#### Scenario 1..11: verdict decision table (BK-2884)
Test: "BK-2884: should decide each testcase from its steps and write <testcases> given a closed Run whose ATCs hold <run>" (loop over the 11 rows; literal table in the ATC spec)
ATCs called: `runs.readJunitWithStepVerdicts({ runId, expected })`.

### File: tests/integration/runs/report/roundTripJunitThroughUpload.test.ts
Fixture: `{ api }` + `playwright`

#### Scenario 1..5: round trip (BK-2904)
Test: "BK-2904: should map every testcase to a chain step and give the new CI Run the verdict <verdict> when the file of <run> is uploaded to the same Test given an unchanged chain" (loop over the 5 rows; literal table in the ATC spec)
ATCs called: `runs.roundTripJunitThroughUpload({ runId, testId, environmentName, expected })` on the Member session.
Test-level assertions: the new Run id is adopted for teardown only if it is still running (it is closed by the upload, so nothing to abort).

### File: tests/e2e/runs/report/downloadRunReport.test.ts
Fixture: `{ test }` with `test.use({ storageState: config.auth.roleStatePath('member') })`

#### Scenario 1..5: button on closed Runs (BK-2877)
Test: "BK-2877: should show exactly one Download JUnit XML button right after Compare with previous run on a <status> Run of the <executor> executor given a Member opening a closed Run" (loop over the 5 rows: passed manual, failed manual, aborted manual, failed agent, failed CI)
Preconditions: per row a Run closed with that status through `seedClosedRun` (agent and CI through the `run:execute` PAT fixture; aborted with reason "Build cancelled"); Member browser session.
ATCs called: `ui.runDetail.expectDownloadOfferedAfterCompare({ projectSlug, workspaceId, runId })`.

#### Scenario 1: name and confirmation (BK-2880)
Test: "BK-2880: should save a file named after the Project slug and the first 8 characters of the Run id and confirm it by name when Download JUnit XML is chosen twice given a closed Run"
Preconditions: one closed Run (failed, manual).
ATCs called: `ui.runDetail.downloadReportAndConfirmByName({ projectSlug, workspaceId, runId, expectedFilename, attempts: 2 })` with `expectedFilename` = `kata-bk596-run-<first 8 of runId>-junit.xml`.
Test-level assertions: none beyond the ATC. The two Examples rows (first, second) are the two iterations inside the ATC; the second attempt clicks again in the same page view.

## 6. Implementation Order

- [ ] `bun run api:sync`; facade types in `api/schemas/runs.types.ts` (`RunUploadResponse`) and any new Run request types; confirm the junit route is in the regenerated types
- [ ] Decide O1 (XML dependency); `tests/utils/junitReport.ts` and its `bun test` unit test (canned file with `&#10;`, `&#9;`, `&#13;`, entities, no CDATA)
- [ ] `DataFactory` (`stepCount`, `createPatName`, `createEvidenceUrl`, `createPipelineUrl`), `tests/data/types.ts`, `tests/data/constants.ts` (`JUNIT_REPORT`)
- [ ] `RunsApi` helpers (`getRun`, `getJunit`, `submitRun`, `postUpload`, `startRun` and `markStep` extensions); spike D6 on staging (`response.text()` after the JSON attempt)
- [ ] `RunFixtureSteps.mintBearer` `name`; `TestSeedSteps` (`seedIsolatedModule` `stepCounts`, `seedClosedRun`, `seedSubmittedRun`)
- [ ] `guardJunitAccess` (BK-2896, BK-2897) with their two ATCs
- [ ] `readJunitFileStructure` (BK-2883, BK-2884) with their ATCs
- [ ] `guardJunitFileContent` (BK-2891, BK-2895) with their ATCs
- [ ] `roundTripJunitThroughUpload` (BK-2904) with its ATC
- [ ] `RunDetailPage` ATCs (BK-2877, BK-2880) and `downloadRunReport`; snapshot the toast and the button with `/playwright-cli` first
- [ ] `bun run kata:manifest`, `bun run types:check`, `bun run lint:check`, `bun test tests/utils`, role projects on staging (`bun run test:integration`, `bun run test:e2e` filtered to the five files)
- [ ] TMS TC transitions to Pull Request when the PR opens (`create_pr`); Automated only lands post-merge via `merged`

## 7. Success Criteria

- [ ] All nine TCs automated; each Examples row is a loop row (44 test instances)
- [ ] Risk beyond AC covered: leak of personal and evidence data (BK-2895), injection and malformed output (BK-2891), non-disclosure (BK-2897), the file being readable by CI (BK-2904)
- [ ] KATA compliance: one method per `@atc` id; no ATC calls an ATC; reusable chains in Steps (not registered in fixtures); helpers without `@atc` for setup reads; locators inline until used twice
- [ ] Expected values are literals from the TCs; the Run JSON is used only as the oracle of `started_at`, `finished_at` and of what must not leak
- [ ] No hardcoded waits, no retries, credentials only through `config` from `@variables`, no secret printed (PATs redacted with `redactKeys: ['token']`, token names unique per run)
- [ ] No code comments (Critical Rule #18)
- [ ] Tests pass on staging; `bun run kata:manifest:check` clean
- [ ] TMS TC moved to Pull Request on PR open (never "Automated" after local validation)

## 8. Runtime estimate

| Phase | First run | Later runs |
|-------|-----------|------------|
| Sessions, arena discovery, module and ATC seed (per file) | ~15 s | ~10 s |
| Seeding about 38 Runs (Test create, start, up to 7 marks, close) | ~2 to 3 min | ~2 to 3 min |
| Integration files (4) | ~4 min | ~3 min |
| E2E file (1, 6 Runs, 6 page loads) | ~1.5 min | ~1 min |
| Total | ~6 to 8 min | ~4 to 6 min |

## 9. Risks

- BK-226 is still Ready For QA in Jira: a BK-2904 failure is triaged against BK-226 first; the round trip is the only test that depends on it and runs last among the API files.
- Staging data accumulates: Runs cannot be deleted, so about 40 closed Runs per execution land in `kata-bk596` (Tests are archived). If the project grows past what the Runs list or the Project pages handle, the arena can be reset by a person; no test depends on the total.
- The arena Project is shared with BK-596 tests that count Runs per Test (`run_count`), not per Project; BK-2785 Tests are fresh per row, so no count collides.
- `time` rounding (OBS-6) and the 4xx `Cache-Control` (OBS-5): the first is asserted as an integer in the floor and ceil range, the second is not asserted. A product change to either needs a plan edit.
- The toast is a sonner stack: two quick downloads can show two toasts; the ATC asserts the latest toast and never counts them. Confirm the selector with a `/playwright-cli` snapshot at Code time.
- The e2e Run page resolves the Project through the active-workspace cookie: `RunDetailPage.goto` already sets `bk_active_ws`.
- Shared-staging contention: other suites mint PATs in the same workspace; names are unique per run and revoked in teardown, a crash before `afterAll` leaves a 1-day PAT that expires on its own.
- `GET` body handling (D6): if `response.text()` after the JSON attempt fails on staging, a framework change in `ApiBase` is needed before any API ATC can ship.
- UI copy and testids are read from `origin/staging` code, not from the live page.

## 10. Review Findings (Phase 3)

Pending. Filled after Code and Review.

### Maintenance (2026-12-17 nightly: BK-2880)

- BK-2880 timed out waiting for the download on its first click: the CI trace has no request to `/api/v1/runs/<id>/junit` and the button stayed idle with no toast, so the click landed before the page hydrated (`goto` waits on `commit`, and `toBeEnabled` passes on server-rendered markup). `RunDetailPage.downloadReportAndConfirmByName` now retries the first click until it starts a download (`toPass`, 10 s per try within `CONTENT_TIMEOUT_MS`); the second click is unchanged. The filename and toast assertions are unchanged, and a button that never downloads still fails.
