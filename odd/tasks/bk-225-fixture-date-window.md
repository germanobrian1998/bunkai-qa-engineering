# Feature: bk-225-fixture-date-window

- Locator: `odd/tasks/bk-225-fixture-date-window.md` (Engram mirror: `odd/bk-225-fixture-date-window/tasks`)
- Branch: `test/BK-225-fixture-date-window` (off `origin/main`, PR to `main`, same path as the BK-1665 maintenance fix in PR #23)
- TDD: off (no project or session TDD config; source: none). Runner: `bun run test <path>` against staging. RED evidence: nightly regression runs 49105636626 and 48552561366 fail on the `assertComposition` guard.
- Delivery strategy: `ask-on-risk`. Forecast: about 150 authored changed lines, one PR.

## Objective

Stop the run-report specs that use the main BK-225 fixture from failing when runs are added to the shared fixture project after it was frozen.

## Problem

`qa-bk-225-fixture-20261117` was frozen with 64 runs started on 2026-11-18. A manual session added 50 runs on 2026-12-01. The composition guard and the exact-count assertions read the report without a date filter, so the nightly regression has been red since 2026-12-02.

## Why

The report endpoint filters by `started_at` calendar day with inclusive `date_from` / `date_to`. Pinning `date_to` to the freeze day isolates the frozen runs without deleting data, needing a Jira or DB admin, or creating a new workspace (the community plan is at 3/3 projects).

## Scope

- `RUN_FIXTURES.main` only. `manualOnly`, `automatedOnly` and `empty` are out of scope (`empty` must never be windowed: its test asserts the project has no runs at all).
- Files: `tests/data/constants.ts`, `tests/components/steps/RunFixtureSteps.ts`, `tests/components/api/RunsApi.ts`, `tests/components/ui/RunsReportPage.ts`, `tests/integration/runs/report/gateReportByPatScope.test.ts`, `tests/integration/runs/report/rejectInvalidReportParams.test.ts`, `tests/e2e/runs/report/paginateRunsUnderMode.test.ts`, `tests/e2e/runs/report/filterRunsByMode.test.ts`, `tests/e2e/runs/report/isolateProjectRuns.test.ts`, the BK-225 `automation-plan.md`.

## Constraints

- KATA rules: no ATC calls an ATC, at most 2 positional params, aliases only, no comments (Rule #18), locators inline.
- The three date-validation rows of `rejectInvalidReportParams` stay unwindowed.
- Expected values stay literals from the recipe (no value derived from the response under test).
- Accepted coverage loss: no exact-count assertion on the unfiltered first page for the main fixture.

## Tasks

- [x] T1 Code the date window (delegated writer: 9 non-trivial files, writer trigger)
- [x] T2 Update the BK-225 `automation-plan.md` (inline, mechanical)
- [x] T3 Verify: the 5 affected specs against staging, `types:check`, `lint:check`, `kata:manifest:check`
- [x] T4 Review: spec compliance and standards, plus the separate verifier
- [ ] T5 Commit and PR to `main`

## Acceptance criteria

- The 5 specs pass against staging with the 50 extra runs still present.
- `rejectInvalidReportParams` date-validation rows unchanged.
- types, lint and kata manifest checks clean.

## Progress

- 2026-12-13: plan approved by the owner; branch created.
- 2026-12-13: T2 done (inline; automation-plan.md status line and section 4 date-window paragraph). T1 dispatched to a delegated writer.
- 2026-12-13: T1 done (delegated writer; added ReportWindow to tests/data/types.ts to avoid 5 inline literals). Parent fix inline: BK-1983 windowed rows keep their original test titles (windowed flag) so Allure history and title-keyed sync stay stable.
- 2026-12-13: T3 done. `bun run test` on the 5 specs against staging: 22 passed (1.7m) across integration-roles and e2e-roles, with the 50 extra runs still in the fixture. types:check clean, lint:check 0 errors, kata:manifest:check up to date.
- 2026-12-13: T4 done. Spec-compliance reviewer ACCEPT (no blocker; LT-1/LT-2 clean). Standards reviewer (separate verifier, /pr-review-lead method) ACCEPT. Minors applied: dropped unused `dateFrom`, unwindowed `readAllRunIds` signature, `applyDateWindow` asserts status 200. Not applied: `goto` initial-response wait (first page is server-rendered, no client fetch to race); shared helper for the two oracle literals (kept explicit). Re-run: 22 passed (1.5m); types clean; lint 0 errors; manifest up to date.

## Next step

T5 commit and PR.
