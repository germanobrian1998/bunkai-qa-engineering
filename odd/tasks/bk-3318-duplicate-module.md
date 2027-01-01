# Feature: bk-3318-duplicate-module

- Locator: `odd/tasks/bk-3318-duplicate-module.md` (Engram mirror: pending)
- Branch: `test/BK-3318-duplicate-module` (off `origin/main`)
- TDD: off (no project or session TDD config). Runner: `bun run test <path>` against staging.
- Delivery strategy: three pull requests, approved by the owner on 2027-01-01.

## Objective

Automate the 10 signed regression cases of BK-3318 (duplicate a Module). The full plan is in `.context/PBI/epics/EPIC-BK-7-project-module-hierarchy/test-specs/BK-3318/`.

## Constraints

- KATA rules, no comments in code, no retries, no fixed waits.
- The seeded Modules `jungla-bk3318-*` on staging are never changed or archived.

## Tasks

- [x] T1 Plan and API types (inline)
- [x] T2 Foundation and content cases: BK-3624, BK-3634, BK-3638, BK-3639 (delegated writer, writer trigger)
- [ ] T3 Refusals and retries: BK-3650, BK-3661, BK-3659, BK-3671, BK-3672 (delegated writer)
- [ ] T4 Explorer case: BK-3687 (delegated writer)
- [ ] T5 Review: three verifiers, spec and standards reviewers, separate verifier
- [ ] T6 Pull requests

## Acceptance criteria

- 36 test instances pass on staging.
- Types, lint and kata manifest checks are clean.

## Progress

- 2027-01-01: T2 done, 16 of 16 on staging.
