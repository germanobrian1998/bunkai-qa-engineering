# Feature: bk-2548-palette-actions

- Locator: `odd/tasks/bk-2548-palette-actions.md` (Engram mirror: `odd/bk-2548-palette-actions/tasks`)
- Branch: `test/BK-2548-palette-actions` (off `main`)
- TDD: off (no project or session TDD config). Runner: `bun run test <path>` against staging.
- Delivery strategy: one pull request, approved by the owner on 2027-01-01 (forecast about 480 lines).

## Objective

Automate the 3 signed regression cases of BK-2548 (command palette actions). The full plan is in `.context/PBI/epics/EPIC-BK-7-project-module-hierarchy/test-specs/BK-2548/`.

## Constraints

- KATA rules, no comments in code, no retries, no fixed waits.
- No new Project in the workspace `QA Kata Test Lifecycle`: it is at its plan limit.

## Tasks

- [x] T1 Plan (inline)
- [x] T2 Components, seeds, config and the 3 specs: BK-2847, BK-2853, BK-2861 (delegated writer, writer trigger)
- [x] T3 Review: three verifiers, spec and standards reviewers, separate verifier (delegated)
- [ ] T4 Pull request, after the owner's OK

## Acceptance criteria

- 10 test instances pass on staging.
- Types, lint and kata manifest checks are clean.

## Progress

- 2027-01-01: plan approved; the 3 TCs are In Automation.
- 2027-01-01: T2 done. 10 of 10 instances passed on staging in two consecutive runs; types, lint and manifest are clean; 12 temporary breaks, at least 3 per ATC, each failed as expected and were reverted. Next: T3.
- 2027-01-01: review of `fbc4ff1` returned 9 fixes, approved by the owner and applied. The search check of BK-2847 now waits 1 second and was seen red with a delayed search. 10 of 10 instances passed on staging in two consecutive runs; types, lint and manifest are clean.
- 2027-01-02: spec and standards reviewers ACCEPT, separate verifier APPROVE on `18f5dd1`; 10 of 10 on staging, rerun by the orchestrator. Next: pull request after the owner's OK.
