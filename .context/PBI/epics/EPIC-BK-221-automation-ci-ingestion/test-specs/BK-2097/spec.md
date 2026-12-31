# BK-2097: CI Integration | Report commit, branch and pipeline with an uploaded results file

| Field | Value |
|-------|-------|
| **Priority** | High for all seven (ROI 1.60 to 4.00); `@high @regression` |
| **Phase** | Standalone (ticket-driven regression automation of a QA-tested Story, ATR BK-3507, PASSED WITH DEFERRALS) |
| **Items** | 7 TCs, 7 ATCs (one `@atc` per TC key), 55 test instances (Examples rows are loop rows) |
| **Dependencies** | None open. BK-226 (upload) and BK-2097 are deployed on staging |
| **Requires** | Staging role sessions (owner, member, viewer), workspace-bound PATs minted at runtime, the Test Lifecycle arena (workspace `QA Kata Test Lifecycle`, Project `kata-bk596`) |
| **Source** | Story BK-2097 (Epic BK-221), ATS BK-3506, ATP BK-3508, ATR BK-3507. Verdicts signed by Brian Germano, 2026-12-31 (ROI comments 15233 to 15239) |

## Summary

Guards the four optional CI details (commit, branch, pipeline name, pipeline URL) of an uploaded results file: recorded exactly as sent, refused by field when invalid, closed to callers without write access, unchanged on a retry, and returned wherever the run is read. One screen case covers the Confirm step.

## Test Cases

Bodies live in Jira (`bun xray test get <KEY>` for the Gherkin). Synced copies sit under the Story's `test-cases/`.

| TMS ID | Title (short) | Level | Rows | Covers |
|--------|---------------|-------|------|--------|
| BK-3470 (TC1) | should record the four details when they are given on the Confirm step | e2e | 1 | AC1, AC8 |
| BK-3468 (TC2) | should record exactly the details sent when a script uploads with a token | integration | 15 | AC2, AC3, AC5, AC6, AC14 |
| BK-3479 (TC9) | should refuse the upload naming the field when a detail is invalid | integration | 21 | AC4, AC6 |
| BK-3483 (TC17) | should not allow the upload when the caller is a viewer or the token lacks run:execute | integration | 8 | AC7 |
| BK-3492 (TC26) | should return the first run when the same upload is retried under one key | integration | 3 | AC10 |
| BK-3493 (TC28) | should answer a conflict when the retry changes, adds or removes a detail | integration | 3 | AC10 |
| BK-3496 (TC31) | should return the four details when the run is read on every surface | integration | 4 | AC13 |

## Regression flows to spec files

| Flow | TCs | Spec file |
|------|-----|-----------|
| A pipeline script sends the details | BK-3468 | `tests/integration/runs/report/recordUploadDetails.test.ts` |
| Refusals and access | BK-3479, BK-3483 | `tests/integration/runs/report/refuseUploadDetails.test.ts` |
| A pipeline retries | BK-3492, BK-3493 | `tests/integration/runs/report/retryUploadDetails.test.ts` |
| Read the details back | BK-3496 | `tests/integration/runs/report/readUploadDetails.test.ts` |
| A person adds the details on the screen | BK-3470 | `tests/e2e/runs/report/uploadResultsWithDetails.test.ts` |

## Out of scope

- The 32 Deferred Tests of the Story, 12 of them merged into a host above. List: comment 15255 on BK-2097.
- Length limits one past the maximum (sprint TC20 to TC23): Deferred by signed decision, covered by the app's unit tests (`lib/runs/ci-context.test.ts`). The four maximum lengths are a row of BK-3468.
- A NUL character: the general query check answers first and names the field in `details.issues`.
- A viewer not being offered the upload action on the screen: a screen check, not this API case.

## Test-Design Checklist

| Line | Answer | Evidence |
|------|--------|----------|
| P1, P2, P5 beyond the ACs | YES | Credentials never echoed, U+2028 and bell refused, ftp and scheme-less URLs, retry equal once normalized, token without the scope |
| P3, P4 concrete, not collapsed | YES | 55 literal rows; AC3, AC4, AC6 and AC10 each hold several rows |
| EP | YES | Valid subsets, normalized, preserved; invalid by format, credentials, empty, blank, control characters |
| BVA | Partial, signed | Maximum lengths in BK-3468; the other boundaries are Deferred (see Out of scope) |
| BVA-D | N/A | Nothing is rounded or truncated |
| ST | YES | First upload, identical retry, changed retry |
| DT | YES | BK-3483: role x token scope x details |
| PW | YES | Subsets of four optional fields: 9 signed rows (all, none, 4 singles, 2 pairs, 1 triple) instead of 16 |
| PARAM | YES | One parameterized ATC per TC |
| RISK | YES | Deferred list referenced above |
| OBS, SEED | YES | Every row was observed on staging on 2026-12-29 except the signed-in viewer rows of BK-3483 and the `zzzzzzz` row of BK-3479, first observed by this automation on 2026-12-31; data is generated through the public API |

## Findings

- F1: `RunHistoryItem` and `RunComparisonRunHeader` in the published API reference do not declare `commit`, `branch`, `pipeline_name` or `pipeline_url`, but staging returns them (sprint matrix, TC31; live spec read on 2026-12-31). Documentation gap, not a behaviour failure. Not filed.

## Acceptance Criteria

- [x] 7 TCs automated, one method per `@atc` id, no ATC calling another ATC
- [x] Every Examples row is a loop row (55 instances); expected values are literals from the TC
- [x] Every refusal and every retry proves the number of runs of its Test
- [x] No comments in code, no fixed waits, no retries, no token value printed
- [x] Tests, types, lint and `kata:manifest:check` clean on staging
