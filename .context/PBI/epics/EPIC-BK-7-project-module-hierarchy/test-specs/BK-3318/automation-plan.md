# Test Automation Plan: BK-3318

> Ticket: BK-3318. TMS-Module | Duplicate a Module with its active structure and ATCs
> Type: integration (9 TCs) + e2e (1 TC)
> Created: 2027-01-01
> Status: approved by Brian Germano on 2027-01-01, three pull requests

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
| D1 Components | New: `ModulesApi` (9 ATCs), `ProjectExplorerPage` (1 ATC), `ModuleTreeSteps`. Extended: `StructureApi`, `AtcsApi`, `DataFactory`, `RunFixtureSteps.mintBearer` (workspace now optional). `ActivityApi` is unchanged: `listActivity` already returns the newest 50 entries | No component models the Module as a resource under test, or the Explorer. `TestSeedSteps` has 408 lines and would pass the 500-line lint limit. None of the 10 ids is in `kata-manifest.json` |
| D2 Data | Each row builds its tree under its own root Module in `kata-bk596` | Names such as "Checkout (copy)" are exact only when no other copy is next to the source |
| D3 Proof that nothing was added | Compare the subtree of that root (Modules, Stories, ACs, ATCs) before and after, and read the `module.duplicated` entries of the source | The Project is shared with other suites, so a Project total could move for other reasons |
| D4 Full tree check in BK-3624 | One row (member token) compares the whole tree; the other five check the answer, the counts and the activity entry | Stated in the signed TC. It avoids about 100 setup requests |
| D5 Reading ATCs (changed during Code: the read needs `expand`, see F1) | `atcs/search` with a token unique to the row and `module_id`, then `GET /atcs/{id}` | The API has no list of the ATCs of a Module |
| D6 BK-3639 | Reads the two seeded Modules in Project `QA BK-3318 Module Duplicate`, never changes them, and archives only its own copy. If a seed is missing it fails with `fixture broken: ...` | The product refuses to create these states. A skip would hide the loss of the only AC5 check |
| D7 Non-member | The viewer calls a Module of `QA Kata BK-596`, by session and with a PAT bound to no workspace | `openForeignArena` already proves the viewer is not a member there. A bound PAT would answer 403, which is BK-3661 |
| D8 Folder and config | `tests/integration/modules/` and `tests/e2e/modules/`, added to `ROLE_SPECS` and to the four role projects of `playwright.config.ts` | The cases need role sessions. Reusing `test-lifecycle/` would hide them under another feature |
| D9 Roles on screen | One `describe` per role with `test.use({ storageState })` | Existing pattern of `uploadResultsWithDetails` |
| D10 Hydration | Opening the context menu retries until the menu is visible (`toPass`) | Same cause as the BK-2880 fix |

### UI elements (`ProjectExplorerPage`)

| Element | testid |
|---------|--------|
| Panel, row, expand | `explorer-panel`, `module-row-{id}`, `module-toggle-{id}` |
| Menu, entry | `explorer-context-menu`, `ctx-duplicate` |
| Dialog, name, confirm | `duplicate-module-form`, `duplicate-module-name`, `duplicate-module-submit` |
| Toast | `[data-sonner-toast]` |
| Selected row | `aria-current="true"` on `module-row-{id}` |

## 3. ATC Registry

Reused as setup only: `TestLifecycleSteps.openMemberArena`, `openScopedSession`, `openForeignArena`; `RunFixtureSteps.mintBearer`; `TestSeedSteps.seedWithHistory`.

### New ATCs

| ATC ID | Component | Method | Fixed assertions |
|--------|-----------|--------|------------------|
| BK-3624 | `ModulesApi` | `duplicateModuleSuccessfully({ source, expected })` | 201; name, parent, description; counts |
| BK-3634 | `ModulesApi` | `duplicateWithoutArchived({ moduleId, counts })` | 201; counts; `atcs_skipped` 0 |
| BK-3638 | `ModulesApi` | `duplicateKeepingStoryAbove({ moduleId })` | 201; 1 Module, 0 Stories, 0 ACs, 1 ATC, 0 skipped |
| BK-3639 | `ModulesApi` | `duplicateLeavingOutAtc({ moduleId })` | 201; 1 of each, 1 skipped |
| BK-3650 | `ModulesApi` | `refuseTakenName({ moduleId, newName, holder })` | 409; `conflict`; reason; archived holder id and name only when archived |
| BK-3661 | `ModulesApi` | `refuseDuplicateToCaller({ moduleId, reason })` | 403; `forbidden`; reason |
| BK-3659 | `ModulesApi` | `hideModuleFromNonMember({ moduleId, unknownId })` | 404; same code and message as the unknown id |
| BK-3671 | `ModulesApi` | `replayDuplicateUnderSameKey({ request, first })` | 201; body equal to the first |
| BK-3672 | `ModulesApi` | `refuseKeyWithOtherPayload({ request })` | 409; `conflict`; message names the key reuse |
| BK-3687 | `ProjectExplorerPage` | `duplicateFromMenu({ slug, workspaceId, moduleId, expectedName })` | Entry enabled; name suggested and focused; 201; dialog closed; exact toast; copy selected. Returns the new id |

### New helpers (no `@atc`)

| Component | Method | Description |
|-----------|--------|-------------|
| `ModulesApi` | `acceptDuplicate` | Setup duplicate with a key, asserts 201 |
| `ModulesApi` | `readSubtree({ projectId, rootId })` | Active Modules, Stories and ACs under a root |
| `StructureApi` | `createModule` with parent and description; `createUserStory` with Jira key; `markStoryReady`, `archiveUserStory`, `archiveAcceptanceCriterion` | Product routes only |
| `AtcsApi` | `readAtc`, `editAtc` | Content of a copy, and an edit that raises the version |
| `ModuleTreeSteps` | `seedCheckoutTree`, `seedFullTree`, `seedWithArchived`, `seedAtcUnderStoryAbove`, `snapshot`, `scopeTo`, `outline`, `contents`, `findSeededModule`, `teardown` | Builds and archives the trees |

## 4. Test Data Strategy

| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Workspaces, Projects, roles | Discover | `openMemberArena`, `openForeignArena` | `beforeAll` | none, long-lived |
| Module trees | Generate | `ModuleTreeSteps` | per test | the root is archived, and its copies with it |
| Archived items | Generate | product DELETE routes | per test | with the root |
| Passed run of the source ATC | Generate | `seedWithHistory` | BK-3624, full row | the Test is archived; the run stays |
| ATC that cannot keep its Story | Discover | `jungla-bk3318-tc17-atc`, `jungla-bk3318-tc18` | per test | only the copy is archived |
| PATs | Generate, 1 day | `mintBearer` (new option: no workspace) | `beforeAll` | revoked in teardown |

## 5. Test Scenarios

Test names: `BK-<TC key>: should ...`, `describe('BK-3318: ...')`.

| File | Test-level checks |
|------|-------------------|
| `duplicateModuleContent` | BK-3624: last in order; order, nesting and new ids; Story draft without Jira key; ATC content, bindings, version 1, unrun; source equal to its earlier snapshot; one activity entry. BK-3634: only active titles, and bindings per row. BK-3638: same Story and AC ids. BK-3639: the left-out ATC is not in the copy and is still active in the source |
| `refuseModuleDuplicate` | After each refusal the subtree is equal and the source has no new activity entry. For BK-3659 a member of that workspace reads it |
| `retryModuleDuplicate` | After each retry, exactly one copy is next to the source |
| `duplicateModuleFromExplorer` | After a reload the copy and its content are listed; the API returns the same Module |

## 6. Implementation Order

- [x] `api:sync`, `modules.types.ts`, types and constants
- [x] Helpers, `ModulesApi`, `ModuleTreeSteps`, config globs
- [x] `duplicateModuleContent`
- [ ] `refuseModuleDuplicate`
- [ ] `retryModuleDuplicate`
- [ ] `ProjectExplorerPage` and `duplicateModuleFromExplorer`
- [ ] `kata:manifest`, types, lint, the four files on staging, two-axis review, separate verifier

Forecast: about 950 authored lines without plan files and generated types, over the 400-line review budget. Proposed slices: (1) foundation and content cases, (2) refusals and retries, (3) the screen case.

## 7. Success Criteria

See `spec.md`. The TCs move to In Automation when Phase 2 opens and reach Automated only when the code is on `main` with CI green.

## 8. Risks

- Staging only: the role projects do not run on `local`, as in BK-2097.
- BK-3639 depends on data the app cannot rebuild. Nobody may clean those two Modules.
- Combinations not observed in the sprint: the viewer as the non-member (the owner was used), and the full source of BK-3624 in one tree. A different answer is a finding, not a reason to change the row.
- `api:sync` brings every contract change since 2026-12-31 and may break other types. Only what fails to compile is touched.
- Each execution leaves about 36 archived trees in `kata-bk596`. Archived Modules cannot be deleted.

## 9. Findings

- F1: `GET /v1/atcs/{id}` declares `acceptance_criterion_ids`, but staging returns `acceptance_criteria` (a list of objects) when `expand=acceptance_criteria` is sent, and neither otherwise. Documentation gap, not a behaviour failure. `api/schemas/modules.types.ts` holds the real shape. Not filed.
