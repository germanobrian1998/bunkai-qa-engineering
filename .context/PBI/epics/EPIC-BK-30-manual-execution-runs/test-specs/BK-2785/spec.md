# BK-2785: TMS-Run Reporting | Download a closed Run as a JUnit XML report

| Field | Value |
|-------|-------|
| **Priority** | High for all nine (ROI 1.50 to 4.00); `@high @regression` |
| **Phase** | Standalone (ticket-driven regression automation of a Story already QA-tested, ATR BK-2912, PASSED WITH DEFERRALS) |
| **Items** | 9 TCs, 9 ATCs (one `@atc` per TC key), 44 test instances (Examples rows are loop rows) |
| **Dependencies** | BK-226 Upload CI results for BK-2904 only (endpoint deployed on staging, Jira status Ready For QA). BK-222 run submission for one row of BK-2895. BK-1995 CI context on `POST /runs` for the CI rows |
| **Requires** | Staging role sessions (owner, member, viewer; `.auth/role-*.json`), workspace-bound `run:execute` and `atc:read` PATs minted at runtime, the Test Lifecycle arena (workspace `QA Kata Test Lifecycle`, Project `kata-bk596`) and the member-owned second workspace (`QA Kata BK-596`), both already used by BK-596 |
| **Source** | Story: BK-2785 (Epic BK-30). Sprint Tests BK-2877..BK-2909, ATS BK-2910, ATP BK-2911, ATR BK-2912 |

## Summary

Automates the nine signed Candidate TCs that guard the new `GET /api/v1/runs/{id}/junit` route and its download button: where the button shows and how the file is named and confirmed (2 UI TCs), the file content contract (structure, verdict per testcase, text safety, no personal or evidence data: 4 API TCs), who may read it and who gets the same 404 (2 API TCs), and the round trip of the file through Upload CI results (1 API TC). Run data is generated per test through the Test Lifecycle arena (Discover the workspace and Project, Generate the module, ATCs, Tests and Runs): the Runs are closed by the recipe, so no running Run is left behind. The one shared piece is a Steps method that seeds a closed Run from a step-outcome recipe (N about 9 reuse), described in `automation-plan.md` section 4.

## Test Cases

> Bodies live in Jira. Synced copies sit under the Story's `test-cases/` (the enriched Gherkin and Variables tables are the source of truth for each ATC);
> run `bun run jira:sync-issues get BK-2785` if they are not on disk. Gherkin Examples: `bun xray test get <KEY>`.
> The Jira-to-markdown sync turned some underscores into asterisks inside the synced bodies (for example `bunkai.run*id`): the plan uses the real names from the product source (`lib/runs/junit-export.ts`).

| TMS ID | Title (short) | Type | Priority | Level | Jira tags |
|--------|---------------|------|----------|-------|-----------|
| BK-2877 (TC1) | should show exactly one Download JUnit XML button right after Compare with previous run on Passed, Failed and Aborted Runs of manual, agent and CI executors | Positive, UI | High | e2e | @high @regression |
| BK-2880 (TC4) | should save a file named after the Project slug and the first 8 characters of the Run id and confirm it by name when Download JUnit XML is chosen twice | Positive, UI | High | e2e | @high @regression |
| BK-2883 (TC7) | should write one testcase per chain position in chain order, the suite timestamp in UTC to the second with Z, time in whole seconds and only the bunkai.* properties the Run has | Positive, API | High | integration | @high @regression |
| BK-2884 (TC8) | should decide each testcase from its steps, count tests, failures and skipped and write one failure line per failed step | Decision table, API | High | integration | @high @regression |
| BK-2891 (TC15) | should keep readable text unchanged and strip characters XML forbids for markup, DOCTYPE, quotes with line breaks, control characters and U+FFFE | Negative/Security, API | High | integration | @high @regression |
| BK-2895 (TC19) | should write no person name or id and no evidence anywhere in the file | Security/Privacy, API | High | integration | @high @regression |
| BK-2896 (TC20) | should answer 200 with application/xml, attachment and private no-store for a viewer and a PAT with atc:read | Positive, API | High | integration | @high @regression |
| BK-2897 (TC21) | should refuse with 401, 403 or the same 404 and return no Run data for signed out, wrong PAT scope, other workspace and missing Run | Negative, API | High | integration | @high @regression |
| BK-2904 (TC28) | should map every testcase to a chain step and give the new CI Run the verdict Passed or Failed per Run status when the downloaded file is uploaded to the same Test | Round trip, API | High | integration | @high @regression |

## Regression flows to spec files

| Flow (Jira regression flow) | TCs | Spec file |
|-----------------------------|-----|-----------|
| JUnit export: download from the run page | BK-2877, BK-2880 | `tests/e2e/runs/report/downloadRunReport.test.ts` |
| JUnit export: file content contract | BK-2883, BK-2884 | `tests/integration/runs/report/readJunitFileStructure.test.ts` |
| JUnit export: file content contract | BK-2891, BK-2895 | `tests/integration/runs/report/guardJunitFileContent.test.ts` |
| JUnit export: access and non-disclosure | BK-2896, BK-2897 | `tests/integration/runs/report/guardJunitAccess.test.ts` |
| JUnit export: CI round trip | BK-2904 | `tests/integration/runs/report/roundTripJunitThroughUpload.test.ts` |

The files live under the existing `runs/report/` folders (Epic "TMS-Run Reporting"), so the role-project matchers in `playwright.config.ts` already own them: no config change.

## Out of scope (listed, not planned)

- The 24 Deferred Tests of the Story (BK-2878, BK-2879, BK-2881, BK-2882, BK-2885, BK-2886, BK-2887, BK-2888, BK-2889, BK-2890, BK-2892, BK-2893, BK-2894, BK-2898, BK-2899, BK-2900, BK-2901, BK-2902, BK-2903, BK-2905, BK-2906, BK-2907, BK-2908, BK-2909). Seven are absorbed as Examples rows of a host (BK-2878 into BK-2877; BK-2886, BK-2887 into BK-2884; BK-2888, BK-2889 into BK-2883; BK-2905 into BK-2904); the rest stay Deferred by signed decision.
- Every excluded Examples row: legacy pre-0149 and "Step 0" Runs (BK-2970), the read-only Project reader (BK-2971), revoked and expired PAT, deleted workspace, lone surrogate (BK-2913), an ATC without steps, a manual Run without environment.
- No Test is created, edited or scored by this plan. Nothing here calls Jira.

## Automation Plan

**Order** (Playwright runs files alphabetically with `workers: 1`, inside each project):
1. `guardJunitAccess` (BK-2896, BK-2897), `guardJunitFileContent` (BK-2891, BK-2895), `readJunitFileStructure` (BK-2883, BK-2884): API only, each seeds its own Runs.
2. `roundTripJunitThroughUpload` (BK-2904) last among the API files: it is the only one that depends on BK-226, so a failure is triaged against BK-226 first.
3. `downloadRunReport` (BK-2877, BK-2880): UI, runs in `e2e-roles`.

**Shared fixtures**:
- `TestLifecycleSteps` (existing): `openMemberArena`, `openScopedSession({ role: 'viewer', workspaceId })`, `openForeignArena`, `release`. Gives the Member session, the viewer session and the second workspace.
- `RunFixtureSteps` (existing, small extension): `mintBearer` (workspace-bound PAT with a chosen name), `openAnonymousApi`, `teardown` (revokes every PAT it minted).
- `TestSeedSteps` (existing, extended): `seedIsolatedModule` (ATCs with 1, 2 and 3 steps), new `seedClosedRun` (closed Run from a recipe), new `seedSubmittedRun` (CI submission with Run-level evidence URLs), `teardown`.
- `tests/utils/junitReport.ts` (new util, not a KATA component): parses and validates the XML (well-formedness, suite, properties, testcases).

**Blocked by**: nothing that stops the plan. Phase 2 starts with `bun run api:sync` (the committed types hold neither `GET /runs/{id}/junit` nor `POST /runs/uploads`) and needs a decision on the XML parser dependency (open question O1).

**Preconditions for the whole scope**: staging only (role accounts and the arena workspaces exist there); `STAGING_USER_*`, `STAGING_MEMBER_*`, `STAGING_VIEWER_*` and `STAGING_ADMIN_*` set (by name, never by value; check presence with `bunx varlock load --agent`). Code carries no comments (Critical Rule #18).

## Test-Design Checklist (test-design-doctrine Part 3)

| Line | Answer | Evidence |
|------|--------|----------|
| P1 risk beyond AC | YES | BK-2895 (privacy allowlist, leak asserted on bytes, name and headers), BK-2891 (injection surface, DOCTYPE, control characters), BK-2897 (non-disclosure 404), BK-2904 (the file is useless if CI cannot read it back) |
| P2 AC is the floor | YES | The nine TCs cover AC1 to AC8, AC10 to AC12, AC16 and AC17; they add the byte-level and decision-table rows above the AC text |
| P3 concrete exploration | YES | Each TC fixes its rows (5 status and executor rows, 11 verdict rows, 7 text rows, 5 caller rows, 5 round-trip rows) with literal expectations |
| P4 no AC collapsed | YES | AC9 (time), AC13 to AC15 (limits, 409, 413) are the Deferred TCs by signed decision, not collapsed here |
| P5 anomaly cases | YES | BK-2891 (markup, DOCTYPE, control characters, U+FFFE and U+FFFF), BK-2897 (missing, foreign, wrong scope, signed out) |
| EP | YES | Run status (passed, failed, aborted), executor (human, agent, ci), caller (viewer, PAT), refusal classes (401, 403, 404) |
| BVA | N/A | The only limits (255, 2,000, 4,500,000) belong to the Deferred TCs (BK-2892 dropped, BK-2893, BK-2899). No boundary is signed in scope |
| BVA-D | N/A | `time` is rounded to a whole second by the product (OBS-6), asserted as an integer inside the floor and ceil of the real duration (open question O4) |
| ST | N/A | Run state changes belong to the lifecycle Stories (BK-36, BK-39); the export only reads closed Runs |
| DT | YES | BK-2884: step combination (failed, blocked, passed, never executed) to testcase result; the 11 rows are the surviving rules, kept as loop rows of one ATC |
| PW | N/A | No 3+ interacting factors; executor x status of BK-2877 is 5 signed rows, not a full grid |
| PARAM | YES | One parameterized `@atc` per TC key; each Examples row is a loop row of the test; the manifest allows one method per `@atc` id |
| RISK | YES | Every TC is High; nothing dropped silently, the Deferred list is in "Out of scope" |
| OBS | YES with caveats | `time` rounding (OBS-6), the 4xx `Cache-Control` of the route (OBS-5, not asserted), toast copy (OBS-4, failure toast not in scope) |
| SEED | YES | Every Run is seeded by the recipe through the public API; the XML is never hand-built, so a regression in the serializer cannot be hidden by the seed |

## Merged TCs

| Removed ID | Merged Into | Reason |
|------------|-------------|--------|
| (none by this plan) | | Absorption of BK-2878, BK-2886, BK-2887, BK-2888, BK-2889 and BK-2905 into their hosts was decided at documentation time (Jira Refinement Notes), not here |

## Updated TCs

None.

## Acceptance Criteria

- [ ] 9 TCs automated, each with its own `@atc('<TC key>')`, one method per ID, no ATC calling another ATC
- [ ] Every Gherkin Examples row is a loop row of a parameterized test or ATC (44 test instances)
- [ ] Expected values are literals from the TC, never read back from the response under test; the only response-side oracle is the Run JSON for `started_at` and `finished_at` and the leak oracle of BK-2895
- [ ] No code comments except toolchain directives (Critical Rule #18)
- [ ] No `waitForTimeout`, no retries, credentials only through `config` from `@variables`, no secret printed (PAT redacted with `redactKeys: ['token']`)
- [ ] Tests pass on staging; `bun run api:sync`, `bun run types:check`, `bun run lint:check`, `bun run kata:manifest:check` and `bun test tests/utils` clean

## Findings

- `GET /api/v1/runs/{id}/junit` authorizes by the PAT owner's user membership, not by the PAT's workspace binding (observed on staging 2026-12-02: a PAT bound to workspace A, minted by a user who is also a member of workspace B, got 200 on a Run of B). Open PO question. The BK-2897 foreign-PAT row proves user non-membership, not workspace binding.
