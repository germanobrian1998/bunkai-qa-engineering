# Test Automation Plan: BK-2097

> Ticket: BK-2097. CI Integration | Report commit, branch and pipeline with an uploaded results file
> Type: integration (6 TCs) + e2e (1 TC)
> Created: 2026-12-31
> Status: approved by Brian Germano on 2026-12-31

## 1. Ticket Summary

- Endpoint under test: `POST /v1/runs/uploads?test_id&environment&idempotency_key&commit&branch&pipeline_name&pipeline_url`, body = JUnit XML, `Content-Type: application/xml`. Signed-in session, or a workspace-bound PAT with `run:execute`; member role or higher.
- Answers asserted: 201 (created), 200 (replay under the same key), 403 (`insufficient_permissions` for a viewer, `missing_capability` for a token without the scope), 409 `idempotency_key_conflict`, 422 `validation_failed` with `details.field`.
- Read surfaces: `GET /v1/runs/{id}`, `/v1/tests/{id}/runs`, `/v1/projects/{id}/runs/report`, `/v1/runs/{id}/compare`.
- Screen: `/projects/{slug}/runs`, `UploadCiResultsDialog`.
- Code evidence: `origin/staging` of `../upex-bunkai-tms` (`lib/runs/ci-context.ts`, `lib/runs/ci-upload-service.ts`, `components/runs/UploadCiResultsDialog.tsx`).
- The committed OpenAPI types already hold the four parameters: `api:sync` is not needed.

## 2. Architecture Decisions

ADR check: nothing passes the three gates; every decision is ticket-local.

| Decision | Value | Rationale |
|----------|-------|-----------|
| D1 Components | New: `RunUploadsApi` (6 ATCs). Extended: `RunsReportPage` (1 ATC), `TestSeedSteps` (1 method), `DataFactory`. `RunsApi` is unchanged | Changed during Code: the six ATCs in `RunsApi` passed the 500-line lint limit. Uploads are their own resource (`/runs/uploads`); the dialog opens from the page `RunsReportPage` models. None of the 7 ids is in `kata-manifest.json` |
| D2 Data | The Test Lifecycle arena; a new Test per scenario that counts runs | A new Test has an empty history, so "no run is created" is an exact empty list, not a before and after total that another suite can move |
| D3 Counting runs | `TestsApi.listRunHistory(testId)` through the member session, at test level | The refused caller may lack read access. BK-3496 proves that an uploaded run is listed there, so an empty list means something. The history lists closed runs only; an upload inserts its run already closed |
| D4 Encoding | `RunUploadsApi` builds the query with `encodeURIComponent` | The TC asks for percent-encoded values. Playwright `params` writes a space as `+`. `RunsApi.postUpload` (BK-2904) is not touched |
| D5 Credentials | Member PAT `run:execute` uploads; member PAT `run:execute` + `atc:read` for BK-3496; viewer session, viewer PATs and member PAT `atc:read` for BK-3483. All minted by `RunFixtureSteps.mintBearer` and revoked in teardown | Existing pattern of `guardJunitAccess` |
| D6 Missing types | `CiDetailsRead` in `api/schemas/runs.types.ts`, intersected with the history item and the comparison header | Finding F1: the published types lack fields the API returns |
| D7 BK-3496 branch | A generated branch per run | The report is filtered by branch; a shared literal would match runs of older executions and could push the run off the first page |
| D8 Folder | `runs/report/` in both levels | The role projects in `playwright.config.ts` already match it: no config change |
| D9 Hydration | Opening the dialog retries the click until the dialog is visible (`toPass`) | Same cause as the BK-2880 maintenance fix: a click before hydration does nothing |
| D10 Fixtures | `{ test }` for the e2e file; the integration files open their sessions through Steps in `beforeAll` and open no browser | Existing pattern |

### UI elements (`RunsReportPage`)

| Element | testid |
|---------|--------|
| Open, dialog | `ci-upload-open`, `ci-upload-dialog` |
| Test, environment, file | `ci-upload-test` (option value = Test id), `ci-upload-env` (option value confirmed at Code time), `ci-upload-input` |
| Mapping, continue, confirm | `ci-upload-step-map`, `ci-upload-continue`, `ci-upload-step-confirm` |
| Details | `ci-upload-commit`, `ci-upload-branch`, `ci-upload-pipeline-name`, `ci-upload-pipeline-url` |
| Create | `ci-upload-create` |

## 3. ATC Registry

Reused as setup only: `TestLifecycleSteps.openMemberArena`, `openScopedSession`; `RunFixtureSteps.mintBearer`; `TestSeedSteps.seedTest`, `ensureEnvironment`; `RunsApi.getRun`; `TestsApi.listRunHistory`; `RunsReportPage.goto`.

### New ATCs

| ATC ID | Component | Method | Fixed assertions |
|--------|-----------|--------|------------------|
| BK-3468 | `RunUploadsApi` | `recordUploadedCiDetails({ upload, expected })` | 201; `executor_mode` `ci`; the four fields equal `expected` |
| BK-3479 | `RunUploadsApi` | `refuseUploadWithInvalidDetail({ upload, field, secrets })` | 422; `validation_failed`; `details.field`; no secret in the answer |
| BK-3483 | `RunUploadsApi` | `refuseUploadToCaller({ upload, reason })` | 403; `forbidden`; `details.reason`; no `run` in the body |
| BK-3492 | `RunUploadsApi` | `replayUploadUnderSameKey({ upload, firstRunId })` | 200; the run id is `firstRunId` |
| BK-3493 | `RunUploadsApi` | `refuseRetryWithOtherDetails({ upload })` | 409; `conflict`; `idempotency_key_conflict` |
| BK-3496 | `RunUploadsApi` | `readCiDetailsOnSurface({ surface, run, expected })` | 200; the entry of the run holds the four details |
| BK-3470 | `RunsReportPage` | `uploadResultsWithCiDetails({ slug, workspaceId, testId, environmentName, xml, details })` | 201 on create; the dialog closes; returns the run id |

### New helpers (no `@atc`)

| Component | Method | Description |
|-----------|--------|-------------|
| `RunUploadsApi` | `acceptUpload` | Setup upload, asserts 201 |
| `TestSeedSteps` | `seedCiUpload({ api, runner, arena, details })` | New Test, first upload accepted with 201; returns the run id and the upload arguments |
| `DataFactory` | `createJunitReport()`, `createBranchName()`, `createIdempotencyKey()` | One suite with one testcase; unique values |

## 4. Test Data Strategy

| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Workspace, Project, environment, roles | Discover | `openMemberArena`, `ensureEnvironment` | `beforeAll` | none, long-lived |
| Test with one ATC in its chain | Generate | `seedTest` | `beforeAll` for BK-3468, BK-3479 and BK-3483; per test for BK-3470, BK-3492 and BK-3493 | archived by `seeds.teardown()` |
| First upload | Generate | `seedCiUpload` | per test (BK-3492, BK-3493), `beforeAll` (BK-3496) | the run stays, runs cannot be deleted |
| PATs | Generate, 1 day | `mintBearer` | `beforeAll` | revoked by `RunFixtureSteps.teardown()` |
| Credentials in a URL | Literal, made up | `constants.ts` | rows | none |

BK-3479 and BK-3483 use separate Tests, so a run created by mistake points to the right case. New types: `CiDetails`, `UploadRequest`. Row tables go in `tests/data/constants.ts`.

About 23 finished runs are added to `kata-bk596` per execution (15 + 3 + 3 + 1 + 1, plus none from refusals).

## 5. Test Scenarios

Test names: `BK-<TC key>: should ...`, `describe('BK-2097: ...')`, tags `@high @regression`.

| File | Test-level checks |
|------|-------------------|
| `recordUploadDetails` | After each upload, `getRun` returns the same four values: they were stored, not only echoed |
| `refuseUploadDetails` | After each refusal, the history of the Test is empty |
| `retryUploadDetails` | After each retry, the history holds exactly the first run, and `getRun` returns its original details |
| `readUploadDetails` | One seeded run, four reads |
| `uploadResultsWithDetails` | The history of the Test holds exactly the returned run; `getRun` returns `ci` and the four values |

## 6. Implementation Order

- [x] Types, constants, `DataFactory`, `RunUploadsApi`, `seedCiUpload`
- [x] BK-3468 with `recordUploadDetails`
- [x] BK-3479 and BK-3483 with `refuseUploadDetails`
- [x] BK-3492 and BK-3493 with `retryUploadDetails`
- [x] BK-3496 with `readUploadDetails`
- [x] BK-3470 with `uploadResultsWithDetails`
- [x] `kata:manifest`, types, lint, the five files on staging, two-axis review, separate verifier

Forecast: about 600 authored lines without plan files, over the 400-line review budget. Proposed slices: the six API cases, then the screen case. To be settled at the git handoff.

## 7. Success Criteria

See `spec.md`. The TCs move to In Automation when Phase 2 opens and reach Automated only when the code is on `main` with CI green.

## 8. Risks

- Staging only: the role projects do not run on `local`, so the `sdet` double gate (local and staging) is met on staging alone, as in BK-2785.
- The signed-in viewer rows of BK-3483 were not run by API in the sprint. A different answer is a finding, not a reason to change the row.
- If the product removes the undeclared fields of F1, BK-3496 fails. That is the regression it guards (AC13).
- Test selects on the screen list every live Test of the arena Project; the ATC selects by Test id, never by position.

## 9. Review Findings (Phase 3)

Closed 2026-12-31. Two staging runs passed: 54 of 54 before the M1 row, 55 of 55 after; lint, types, unit tests, format and repo gates clean.

- Spec reviewer: no blocker, every row matches the signed TCs.
- Standards reviewer: 1 blocker, the POST ATCs returned no payload (A-H3). Fixed.
- Separate verifier: approve. M1: `zz!` is refused by its length, so no row exercised the hexadecimal rule. Fixed with the row `zzzzzzz`, approved by the owner; BK-3479 updated in Jira and Xray.
- Accepted: `RunsApi.postUpload` and `RunUploadsApi` both post to `/runs/uploads` (D1, D4).
