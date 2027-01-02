# BK-3318: TMS-Module | Duplicate a Module with its active structure and ATCs

| Field | Value |
|-------|-------|
| **Priority** | `@critical` for BK-3624, BK-3638 and BK-3687, `@high` for the rest; all `@regression` |
| **Phase** | Standalone (ticket-driven regression automation of a QA-tested Story, ATR BK-3694 and ReTest BK-3713) |
| **Items** | 10 TCs, 10 ATCs (one `@atc` per TC key), 36 test instances (Examples rows are loop rows) |
| **Dependencies** | The BK-3318 endpoint is deployed on staging |
| **Requires** | Staging role sessions (owner, admin, member, viewer), PATs minted at runtime, the Test Lifecycle arena (workspace `QA Kata Test Lifecycle`, Project `kata-bk3318`, used only by these cases), the member-owned workspace `QA Kata BK-596`, two seeded Modules for BK-3639 |
| **Source** | Story BK-3318 (Epic BK-7), ATS BK-3692, ATP BK-3693. Verdicts signed by Brian Germano, 2027-01-01 (ROI comments 15300 to 15308 and 15326) |

## Summary

Guards the copy of a Module: what travels, what stays behind, who may do it, and that a retry never makes a second copy. One screen case covers the Explorer menu, the dialog and the result message.

## Test Cases

Bodies live in Jira (`bun xray test get <KEY>` for the Gherkin). Synced copies sit under the Story's `test-cases/`.

| TMS ID | Title (short) | Level | Rows | Covers |
|--------|---------------|-------|------|--------|
| BK-3624 (TC1) | should create a clean copy of the whole active tree when a writer duplicates a nested Module | integration | 6 | AC1, AC2, AC9, AC14 |
| BK-3634 (TC12) | should leave archived items out when an active Module holds some | integration | 6 | AC3 |
| BK-3638 (TC16) | should keep the original Story and ACs when the ATC belongs to a Story above | integration | 2 | AC4 |
| BK-3639 (TC17) | should leave out and count the ATC when its Story is archived or outside the branch | integration | 2 | AC5 |
| BK-3650 (TC28) | should refuse the chosen name when a sibling already has it | integration | 5 | AC7 |
| BK-3661 (TC37) | should refuse with 403 when the caller is a viewer or the token lacks access | integration | 4 | AC9 |
| BK-3659 (TC38) | should answer 404 when the caller is not a member of the workspace | integration | 2 | AC9 |
| BK-3671 (TC48) | should return the first result without a second copy when the request is repeated with its key | integration | 2 | AC11 |
| BK-3672 (TC49) | should answer 409 when the key is reused with another payload | integration | 2 | AC11 |
| BK-3687 (TC64) | should close the dialog, report the counts and select the copy when the duplicate succeeds | e2e | 5 | AC12, AC13 |

## Regression flows to spec files

| Flow | TCs | Spec file |
|------|-----|-----------|
| Copy its content | BK-3624, BK-3634, BK-3638, BK-3639 | `tests/integration/modules/duplicateModuleContent.test.ts` |
| Refusals and access | BK-3650, BK-3661, BK-3659 | `tests/integration/modules/refuseModuleDuplicate.test.ts` |
| Safe retries | BK-3671, BK-3672 | `tests/integration/modules/retryModuleDuplicate.test.ts` |
| A person uses the Explorer | BK-3687 | `tests/e2e/modules/duplicateModuleFromExplorer.test.ts` |

## Out of scope

- The 58 Deferred Tests of the Story, 15 of them merged into a host above. List: comment 15324 on BK-3318.
- AC6 (default name), AC8 (200 items) and AC10 (missing or archived source) have no regression Test by signed decision. The app's own tests cover them.
- BK-3665, BK-3669, BK-3670 and BK-3686 (sprint TC42, TC46, TC47, TC60) were never run: their preconditions are still missing.

## Test-Design Checklist

| Line | Answer | Evidence |
|------|--------|----------|
| P1, P2, P5 beyond the ACs | YES | Case and HTML variants of a taken name, a token of another workspace, keys at both length limits |
| P3, P4 concrete, not collapsed | YES | 36 literal rows |
| EP | YES | Writers, non-writers, non-members; active and archived holders |
| BVA | Partial, signed | Key length 8 and 128. The 200-item and name limits are Deferred |
| BVA-D | N/A | Nothing is rounded |
| ST | YES | First request, identical retry, changed retry |
| DT | YES | BK-3661: role x token scope x token workspace |
| PW | N/A | No case combines three free factors |
| PARAM | YES | One parameterized ATC per TC |
| RISK | YES | Deferred list referenced above |
| OBS, SEED | YES | Every row was observed on staging on 2026-12-30 or 2027-01-01, except the combinations listed in the plan, section 8 |

## Acceptance Criteria

- [ ] 10 TCs automated, one method per `@atc` id, no ATC calling another ATC
- [ ] Every Examples row is a loop row (36 instances); expected values are literals from the TC
- [ ] Every refusal and every retry proves what exists next to the source
- [ ] No comments in code, no fixed waits, no retries, no token value printed
- [ ] Tests, types, lint and `kata:manifest:check` clean on staging
