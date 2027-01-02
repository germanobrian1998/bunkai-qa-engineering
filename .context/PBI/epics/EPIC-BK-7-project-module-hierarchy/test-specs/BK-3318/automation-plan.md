# Test Automation Plan: BK-3318

> Ticket: BK-3318. TMS-Module | Duplicate a Module with its active structure and ATCs
> Type: integration (9 TCs) + e2e (1 TC)
> Created: 2027-01-01
> Status: approved by Brian Germano on 2027-01-01, three pull requests. Revised the same day with the approved review fixes and the Project `kata-bk3318`

## 1. Ticket Summary

- Endpoint under test: `POST /v1/modules/{id}/duplicate`, optional body `{ new_name }`, optional `Idempotency-Key`. Signed-in session, or a PAT with `atc:write`; member role or higher.
- Answers asserted: 201, 403 (`forbidden_role`, `missing_capability`, `token_workspace_mismatch`), 404 `not_found`, 409 (`module_slug_duplicate`, `module_name_archived`, key reused).
- Read surfaces: `GET /v1/projects/{id}/modules`, `/v1/atcs/search`, `/v1/atcs/{id}`, `/v1/activity`.
- Screen: `/projects/{slug}`, `duplicate-module-dialog.tsx`, context menu in `Sidebar.tsx`.
- The committed OpenAPI types do not hold this endpoint: `api:sync` is needed.

## 2. Architecture Decisions

ADR check: nothing passes the three gates; every decision is ticket-local.

| Decision | Value | Rationale |
|----------|-------|-----------|
| D1 Components | New: `ModulesApi` (9 ATCs), `ProjectExplorerPage` (1 ATC), `ModuleTreeSteps`. Extended: `StructureApi`, `AtcsApi`, `DataFactory`, `ActivityApi` (reads back past the newest 50 entries), `TestLifecycleSteps.openMemberArena` (optional Project name), `RunFixtureSteps.mintBearer` (`workspaceId` is a string, or `null` for a token bound to no workspace) | No component models the Module as a resource under test, or the Explorer. `TestSeedSteps` has 408 lines and would pass the 500-line lint limit. None of the 10 ids is in `kata-manifest.json` |
| D2 Data | The cases have their own Project, `kata-bk3318`, in the workspace `QA Kata Test Lifecycle`; `openMemberArena({ projectName })` finds or creates it. A row that copies builds its tree under its own root Module. Rows that only refuse share one: the four BK-3661 rows one source, the four active BK-3650 rows one pair, the two BK-3672 rows one first request. A shared tree is built by the first row that needs it, so each row also passes alone | Names such as "Checkout (copy)" are exact only when no other copy is next to the source. A refusal adds nothing, and archived Modules cannot be deleted |
| D3 Proof that nothing was added | Compare the subtree of that root (Modules, Stories, ACs, ATCs) before and after, and read the activity back to the creation of the source ATCs. A refusal expects those `atc.created` entries, no other one with the search word, and no `module.duplicated` entry of the source. BK-3672 expects exactly the entry of the first request | Runs can overlap in the Project, so its total could move for other reasons. Finding the seed entries proves the feed was read far enough |
| D4 Full tree check in BK-3624 | One row (member token) compares the whole tree; the other five check the answer, the counts and the activity entry, and their local titles say so | Stated in the signed TC. It avoids about 100 setup requests. The title in Jira is unchanged |
| D5 Reading ATCs (changed during Code: the read needs `expand`, see F1) | `atcs/search` with a search word unique to the tree and `module_id`, then `GET /atcs/{id}` | The API has no list of the ATCs of a Module |
| D6 BK-3639 | Reads the two seeded Modules in Project `QA BK-3318 Module Duplicate`, never changes them, and archives only its own copy. Before the request, `watchCopies` records the active Modules and the newest activity entry. After the 201, `adoptCopy` records the id of the copy, and teardown archives that Module; an `already_archived` answer is accepted for it. When the ATC is red and returned no id, teardown looks for later `module.duplicated` entries of that seed by the same caller, outside the baseline, and archives the Module only when there is exactly one. Any other new Module next to the seed is printed as a warning and left alone, because it may belong to an overlapping run. Known limit: if the red request created nothing and an overlapping run of the same user made the single copy, that copy is archived. If a seed is missing it fails with `fixture broken: ...` | The product refuses to create these states. A skip would hide the loss of the only AC5 check |
| D7 Non-member | The viewer calls a Module of `QA Kata BK-596`, by session and with a PAT bound to no workspace | `openForeignArena` already proves the viewer is not a member there. A bound PAT would answer 403, which is BK-3661 |
| D8 Folder and config | `tests/integration/modules/` and `tests/e2e/modules/`, added to `ROLE_SPECS` and to the four role projects of `playwright.config.ts` | The cases need role sessions. Reusing `test-lifecycle/` would hide them under another feature |
| D9 Roles on screen | One `describe` per row with `test.use({ storageState })` | Existing pattern of `uploadResultsWithDetails` |
| D10 Hydration | Opening the context menu retries until the menu is visible (`toPass`) | Same cause as the BK-2880 fix |

### UI elements (`ProjectExplorerPage`)

| Element | testid |
|---------|--------|
| Panel, row, expand | `explorer-panel`, `module-row-{id}`, `module-toggle-{id}` |
| Menu, entry | `explorer-context-menu`, `ctx-duplicate` |
| Dialog, name, confirm | `duplicate-module-form`, `duplicate-module-name`, `duplicate-module-submit` |
| Toast | `[data-sonner-toast]`, exact text passed in by the test |
| Selected row | `aria-current="true"` on `module-row-{id}` |

## 3. ATC Registry

Reused as setup only: `TestLifecycleSteps.openMemberArena`, `openScopedSession`, `openForeignArena`; `RunFixtureSteps.mintBearer`; `TestSeedSteps.seedWithHistory`.

### New ATCs

| ATC ID | Component | Method | Fixed assertions |
|--------|-----------|--------|------------------|
| BK-3624 | `ModulesApi` | `duplicateModuleSuccessfully({ source, expected })` | 201; name, parent, description; counts |
| BK-3634 | `ModulesApi` | `duplicateWithoutArchived({ moduleId, counts })` | 201; `atcs_skipped` 0; counts |
| BK-3638 | `ModulesApi` | `duplicateKeepingStoryAbove({ moduleId, counts })` | 201; 0 Stories, 0 ACs and 0 skipped; counts (1 Module, 1 ATC) |
| BK-3639 | `ModulesApi` | `duplicateLeavingOutAtc({ moduleId, counts })` | 201; at least 1 skipped; counts (1 of each, 1 skipped) |
| BK-3650 | `ModulesApi` | `refuseTakenName({ moduleId, newName, archivedHolder })` | 409; `conflict`; reason; archived holder id and name only when archived |
| BK-3661 | `ModulesApi` | `refuseDuplicateToCaller({ moduleId, reason })` | 403; `forbidden`; reason |
| BK-3659 | `ModulesApi` | `hideModuleFromNonMember({ moduleId, unknownId })` | 404 `not_found`; the same error object as for the unknown id, apart from `request_id` |
| BK-3671 | `ModulesApi` | `replayDuplicateUnderSameKey({ request, first })` | 201; body equal to the first |
| BK-3672 | `ModulesApi` | `refuseKeyWithOtherPayload(request)` | 409; `conflict`; message names the key reuse |
| BK-3687 | `ProjectExplorerPage` | `duplicateFromMenu({ slug, workspaceId, moduleId, expectedName, toast })` | Entry enabled; name suggested and focused; 201; dialog closed; exact toast; copy selected. Returns the new id |

### New helpers (no `@atc`)

| Component | Method | Description |
|-----------|--------|-------------|
| `ModulesApi` | `acceptDuplicate` | Setup duplicate with a key, asserts 201 |
| `ActivityApi` | `listActivityBackTo({ workspaceId, target, reached })` | Pages back through the feed until the target is found; throws after 20 pages |
| `StructureApi` | `createModule` with parent and description; `createUserStory` with description and Jira key; `createAcceptanceCriterion` with description; `archiveModuleOnce` (accepts `already_archived`); `markStoryReady`, `archiveUserStory`, `archiveAcceptanceCriterion` | Product routes only |
| `AtcsApi` | `readAtc`, `editAtc` | Content of a copy, and an edit that raises the version |
| `ModuleTreeSteps` | `seedCheckoutTree`, `seedFullTree`, `seedWithArchived`, `seedAtcUnderStoryAbove`, `watchCopies`, `adoptCopy`, `readActivitySinceSeed`, `snapshot` (active Modules, Stories, ACs and ATCs under a root), `scopeTo`, `outline`, `contents`, `findSeededModule`, `teardown` | Builds and archives the trees |

## 4. Test Data Strategy

| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Workspaces, Projects, roles | Discover (`kata-bk3318` is created once if missing) | `openMemberArena`, `openForeignArena` | `beforeAll` | none, long-lived |
| Module trees | Generate | `ModuleTreeSteps` | per test; shared by the rows that only refuse (D2) | the root, named `Kata BK-3318 store <search word>`, is archived, and its copies with it |
| Archived items | Generate | product DELETE routes | per test | with the root |
| Passed run of the source ATC | Generate | `seedWithHistory` | BK-3624, full row | the Test is archived; the run stays |
| ATC that cannot keep its Story | Discover | `jungla-bk3318-tc17-atc`, `jungla-bk3318-tc18` | per test | only the copy of the run is archived (D6) |
| PATs | Generate, 1 day | `mintBearer` (`null`: no workspace) | `beforeAll` | revoked in teardown |

The BK-2548 suite also seeds its own Modules in `kata-bk3318`, at the root and named `Kata BK-2548 <search word>`, and archives them.

## 5. Test Scenarios

Test names: `BK-<TC key>: should ...`, `describe('BK-3318: ...')`.

| File | Test-level checks |
|------|-------------------|
| `duplicateModuleContent` | BK-3624: position above every sibling; order and positions, nesting and new ids; descriptions of the Module, a Story and an AC; Story draft without Jira key; ATC content, bindings, version 1, unrun; source equal to its earlier snapshot; one activity entry. BK-3634: only active titles, and bindings per row. BK-3638: same Story and AC ids. BK-3639: the left-out ATC is not in the copy and is still active in the source |
| `refuseModuleDuplicate` | After each refusal the subtree is equal and the activity holds only the creation of the seed ATCs. For BK-3659 a member of that workspace reads it |
| `retryModuleDuplicate` | After each retry, exactly one copy is next to the source. BK-3672: the only activity entry is the one of the first request |
| `duplicateModuleFromExplorer` | After a reload the copy and its content are listed with their names; the API returns the same Module |

## 6. Implementation Order

- [x] `api:sync`, `modules.types.ts`, types and constants
- [x] Helpers, `ModulesApi`, `ModuleTreeSteps`, config globs
- [x] `duplicateModuleContent`
- [x] `refuseModuleDuplicate`
- [x] `retryModuleDuplicate`
- [x] `ProjectExplorerPage` and `duplicateModuleFromExplorer`
- [ ] `kata:manifest`, types, lint, the four files on staging, two-axis review, separate verifier

Forecast: about 950 authored lines without plan files and generated types, over the 400-line review budget. Proposed slices: (1) foundation and content cases, (2) refusals and retries, (3) the screen case.

## 7. Success Criteria

See `spec.md`. The TCs move to In Automation when Phase 2 opens and reach Automated only when the code is on `main` with CI green.

## 8. Risks

- Staging only: the role projects do not run on `local`, as in BK-2097.
- BK-3639 depends on data the app cannot rebuild: the Modules `jungla-bk3318-tc17-atc` and `jungla-bk3318-tc18`, and `jungla-bk3318-tc17-story`, which holds the Story of the first. Nobody may change, move, archive or clean them. Ely, the developer, seeded them on staging (comment 15299 on BK-3318, 2027-01-01) because the product refuses to create these states. How they were written is not recorded in this repository. If one is lost, its row fails with `fixture broken: ...`, AC5 loses its only regression check, and the developer has to seed it again.
- `external_url: null` on a copied Story (BK-3624) cannot fail today: no product route writes `external_url`, so the source is null as well. The check stays as a guard for the day a route does.
- Combinations not observed in the sprint: the viewer as the non-member (the owner was used), and the full source of BK-3624 in one tree. A different answer is a finding, not a reason to change the row.
- `api:sync` brings every contract change since 2026-12-31 and may break other types. Only what fails to compile is touched.
- Each full execution of the four files leaves 132 archived Modules, measured by SQL on 2027-01-01: 124 in `kata-bk3318`, 6 in `kata-bk596` of `QA Kata BK-596` (BK-3659) and 2 in `QA BK-3318 Module Duplicate` (BK-3639). That is about 4,000 a month with one run a day. Archived Modules cannot be deleted, and the Explorer page loads the names of all archived Modules of its Project, so BK-3687 may slow down over time. The Project of its own keeps this growth away from the other suites.

## 9. Findings

- F1: `GET /v1/atcs/{id}` declares `acceptance_criterion_ids`, but staging returns `acceptance_criteria` (a list of objects) when `expand=acceptance_criteria` is sent, and neither otherwise. Documentation gap, not a behaviour failure. `api/schemas/modules.types.ts` holds the real shape. Not filed.
