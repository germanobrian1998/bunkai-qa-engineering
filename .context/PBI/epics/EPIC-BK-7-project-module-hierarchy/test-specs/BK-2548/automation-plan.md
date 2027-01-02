# Test Automation Plan: BK-2548

> Ticket: BK-2548. Command Palette | Create an ATC or Test and open a Module's Bugs from it
> Type: e2e (3 TCs)
> Created: 2027-01-01
> Status: approved by Brian Germano on 2027-01-01, one pull request

## 1. Ticket Summary

- Front end only. `CommandPalette` is mounted in the sidebar; `Ctrl+K` opens it and never toggles it.
- Targets: `/projects/{slug}/atcs/new`, `/projects/{slug}/tests/new`, `/projects/{slug}/bugs?module={id}`.
- Show Bugs entries come from `GET /api/v1/search`, sent from 2 characters on, at most 5 Modules.

## 2. Architecture Decisions

ADR check: nothing passes the three gates; every decision is ticket-local.

| Decision | Value | Rationale |
|----------|-------|-----------|
| D1 Components | New: `CommandPalettePage` (3 ATCs), `BugsListPage` (helpers), `CommandPaletteSteps` (seed and teardown). Extended: `BugApi.archiveBug`, `UiFixture` | No component in `kata-manifest.json` models the palette or the Bug Reports list. None of the 3 ids is taken |
| D2 Projects | First Project `kata-bk596`, second `kata-bk3318`, both found with `openMemberArena` | The workspace is on the community plan and already holds 3 of 3 Projects, so a Project of its own is impossible. Beats a new workspace, which would add invitations and permanent data for one precondition |
| D3 Seeds | Generate one Module name per file run, with one open Bug in the Module. BK-2853 creates it in both Projects, BK-2861 only in `kata-bk596`, because its TC asks for a unique name. The other Bug goes in the scaffold Module of `kata-bk596` | A deleted Module is only archived, so a fixed name would collide. The name is unique, so "exactly two entries" cannot be moved by other data |
| D4 Nothing was created (BK-2847) | In the ATC: the browser sends no write to `/api/v1/atcs` or `/api/v1/tests`. In the test: the activity since the seed holds no other `atc.created` or `test.created` of the member | The API has no list of the ATCs of a Project, so a count is not available |
| D5 Absence for a Viewer (BK-2861) | Checked before typing, and again after a search has answered and the input is cleared | The Project screen publishes the permission in an effect. A single early check could pass before the permission arrives |
| D6 Opening the palette | `Ctrl+K` retried with `toPass` until the palette is visible | The shortcut works only after hydration. A repeat is safe because the shortcut never closes |
| D7 Folder and config | `tests/e2e/command-palette/`, added to `ROLE_SPECS` and to the `e2e-roles` and `smoke-roles-ui` projects | The cases need the member and viewer sessions. `smoke-roles-ui` selects only `@smoke`, so it runs none of them today |
| D8 No search before the choice (BK-2847) | A `waitForRequest` of 1 second on the search path must end in its timeout, and the request record kept since before the palette opened must hold no search. Any other error fails the test | The product delays the search by 250 ms, so an instant check could pass before a wrong request is sent. An absence has no event to wait for, so this is the one fixed wait of the suite |

### UI elements

| Element | testid |
|---------|--------|
| Palette, guidance, actions group | `command-palette`, `command-palette-guidance`, `command-palette-actions` |
| Create entries | `command-palette-action-create-atc`, `command-palette-action-create-test`; highlighted = `aria-selected="true"` |
| Show Bugs entry | `command-palette-action-bugs-{module_id}` |
| New ATC form | `new-atc-editor`, `new-atc-title`, `new-atc-module`, `atc-technique-select`, `atc-priority-select`, `new-atc-tags` |
| New Test form | `new-test-builder`, `new-test-title`, `new-test-chain-row-{n}` |
| Bug list | `bugs-list-view`, `bugs-list-module-filter`, `bugs-list-filter-status-{v}`, `bugs-list-filter-severity-{v}`, `bugs-list-row-{id}` |
| Write controls of the list | `bugs-list-new-button`, `bugs-list-row-select`, `bugs-list-select-all`, `bugs-list-status-advance`, `bugs-list-assignee-select` |
| Header buttons | `project-new-atc`, `project-new-test` |

## 3. ATC Registry

Reused as setup only: `TestLifecycleSteps.openMemberArena`, `TestSeedSteps.seedTest`, `StructureApi.createModule` and `archiveModule`, `BugApi.provisionBug` and `listModules`, `ActivityApi.listActivityBackTo`.

### New ATCs

All three start on a screen the test already opened.

| ATC ID | Component | Method | Fixed assertions |
|--------|-----------|--------|------------------|
| BK-2847 | `CommandPalettePage` | `openCreateForm({ action, input, path })` | Actions are exactly Create ATC (highlighted), Create Test; no search request (D8); palette closed; exact URL without query; empty form; no write request |
| BK-2853 | `CommandPalettePage` | `showModuleBugs({ moduleName, entries, target })` | Exactly two Show Bugs entries, each with the Module name and its Project; palette closed; exact URL with only `module` |
| BK-2861 | `CommandPalettePage` | `showModuleBugsAsViewer({ moduleName, moduleId, slug })` | No header create button; no Actions group and no create entry, before typing and after a search is cleared; exact URL |

### New helpers (no `@atc`)

| Component | Method | Description |
|-----------|--------|-------------|
| `CommandPalettePage` | `goto({ screen, slug, workspaceId, itemId })` | Sets the active workspace, opens a Project screen and waits until that screen rendered |
| `BugsListPage` | `expectStatusFilter`, `expectOnlyModule({ moduleId, bugIds })`, `expectReadOnly` | Filter values, pressed chips, exact rows, no write control |
| `BugApi` | `archiveBug` | Teardown, asserts 200 |
| `CommandPaletteSteps` | `seedNamesakeModules`, `seedUniqueModule`, `listCreatedSinceTest`, `teardown` | Modules and Bugs of D3, archived at the end; the activity read of D4 |

"Form is empty" means: title, Module, technique, priority and tags unset and no anchor for the ATC; title and chain empty, and no prefilled tags, for the Test. The Steps and Assertions editors of a new ATC are not checked: the product itself starts them with the placeholders `01. ` and `- `, so they are never empty, and that text is not part of the signed TC.

## 4. Test Data Strategy

| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Workspace, Projects, roles | Discover | `openMemberArena` | `beforeAll` | none, long-lived |
| Open ATC | Discover | scaffold ATC of `kata-bk596` | `beforeAll` | none |
| Open Test | Generate | `seedTest` | `beforeAll` | archived |
| Modules with one Bug each, and a Bug outside | Generate | `CommandPaletteSteps` | `beforeAll`: two Modules for BK-2853, one for BK-2861 | Bugs and Modules archived |

## 5. Test Scenarios

Fixture `{ test }`, one `describe` per file with the `storageState` of the role. Test names: `BK-<TC key>: should ...`.

| File | Rows | Test-level checks |
|------|------|-------------------|
| `openCreateForm` | 6, as signed: workbench x 3, Bug Reports list, open ATC, open Test | No `atc.created` or `test.created` since the seed |
| `showModuleBugs` | 3, as signed: first Project, second Project, from a list filtered by status open | Module filter, no pressed chip, only the Bug of that Module |
| `limitViewerActions` | 1 | The same list check, and no control to create or edit |

## 6. Implementation Order

- [x] `BugApi.archiveBug`, `BugsListPage`, `CommandPalettePage`, `CommandPaletteSteps`, fixture, config globs
- [x] `openCreateForm`
- [x] `showModuleBugs`
- [x] `limitViewerActions`
- [ ] `kata:manifest`, types, lint, the three files on staging, two-axis review, separate verifier

Forecast: about 480 authored lines without plan files. Proposed delivery: one pull request, because the three files share one component and splitting it would leave a slice without tests.

## 7. Success Criteria

See `spec.md`. The TCs move to In Automation when Phase 2 opens and reach Automated only when the code is on `main` with CI green.

## 8. Risks

- Staging only: the role projects do not run on `local`.
- The suite writes in `kata-bk3318`, which the BK-3318 plan reserves for its own cases. Those cases check only the tree under their own root, so the seeds do not disturb them. That plan gets one line in the same commit.
- D4 fails if another run of the same member creates ATCs or Tests at the same moment. Staging runs already avoid the nightly window.
- Each execution leaves 3 archived Modules, 5 archived Bugs and 1 archived Test.
- In `kata-bk596` and `kata-bk3318` the Project name equals the slug, so the test cannot tell whether a Show Bugs entry shows the name or the slug.
- The viewer was observed in another workspace during the sprint, not in this one.
