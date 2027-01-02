# BK-2548: Command Palette | Create an ATC or Test and open a Module's Bugs from it

| Field | Value |
|-------|-------|
| **Priority** | `@critical` for BK-2861, `@high` for BK-2847 and BK-2853; all `@regression` |
| **Phase** | Standalone (ticket-driven regression automation of a QA-tested Story, ATR BK-2873) |
| **Items** | 3 TCs, 3 ATCs (one `@atc` per TC key), 10 test instances (Examples rows are loop rows) |
| **Dependencies** | The palette actions are deployed on staging |
| **Requires** | Staging sessions of the member and the viewer; the workspace `QA Kata Test Lifecycle` with the Projects `kata-bk596` and `kata-bk3318` |
| **Source** | Story BK-2548 (Epic BK-7), ATS BK-2871, ATP BK-2872. Verdicts signed by Brian Germano, 2027-01-01 (ROI comments 15329, 15330 and 15331) |

## Summary

Guards the three journeys a person starts from the palette: open an empty create form of the current Project, reach the Bugs of one Module, and see only what a Viewer may do.

## Test Cases

Bodies live in Jira (`bun xray test get <KEY>` for the Gherkin).

| TMS ID | Title (short) | Level | Rows | Covers |
|--------|---------------|-------|------|--------|
| BK-2847 (TC2) | should open the empty form of the current Project when a writer chooses a create action | e2e | 6 | AC1, AC2 |
| BK-2853 (TC8) | should open the Bug Reports list filtered only by that Module given two Projects with a Module of the same name | e2e | 3 | AC6, AC7 |
| BK-2861 (TC16) | should offer Show Bugs but no create action when a Viewer uses the palette | e2e | 1 | AC8, AC9 |

## Regression flows to spec files

| Flow | TC | Spec file |
|------|----|-----------|
| Start work from the keyboard | BK-2847 | `tests/e2e/command-palette/openCreateForm.test.ts` |
| Reach the Bugs of a Module | BK-2853 | `tests/e2e/command-palette/showModuleBugs.test.ts` |
| What a Viewer can do | BK-2861 | `tests/e2e/command-palette/limitViewerActions.test.ts` |

## Out of scope

- The 22 Deferred Tests of the Story, 4 of them merged into a host above. List: comment 15337 on BK-2548.
- AC3, AC4, AC5, AC8.2, AC8.3, AC10 and AC11 have no regression Test by signed decision.

## Test-Design Checklist

| Line | Answer | Evidence |
|------|--------|----------|
| P1, P2, P5 beyond the ACs | YES | No search request before typing, nothing created, other filters cleared |
| P3, P4 concrete, not collapsed | YES | 10 literal rows |
| EP | YES | Writer and Viewer; four Project screens; keyboard and mouse |
| BVA, BVA-D | N/A | No range in these TCs; the 2-character search limit is Deferred (BK-2849) |
| ST | N/A | No stateful flow in scope |
| DT | YES | BK-2847: screen x action x input, as signed |
| PW | YES | The same six rows reduce 4 screens x 2 actions x 3 inputs |
| PARAM | YES | One parameterized ATC per TC |
| RISK | YES | Deferred list referenced above |
| OBS, SEED | YES | Every behaviour was observed on staging in ATR BK-2873; the seeds are new |

## Acceptance Criteria

- [ ] 3 TCs automated, one method per `@atc` id, no ATC calling another ATC
- [ ] Every Examples row is a loop row (10 instances); expected values are literals from the TC
- [ ] Every absence is asserted after the palette proved it is live
- [ ] No comments in code, no fixed waits, no retries. One approved exception: BK-2847 watches for a search request during 1 second before the choice (plan D8)
- [ ] Tests, types, lint and `kata:manifest:check` clean on staging
