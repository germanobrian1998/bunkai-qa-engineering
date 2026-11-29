# ATC Spec: BK-2187 - Archive dialog counts finished Runs only

> Ticket: BK-2187 (TC48, regression of BK-2241)
> Component: TestDetailPage (tests/components/ui/TestDetailPage.ts), EXISTING, extended (PR6)
> Type: UI - Verification
> Parent Story: BK-596

## 1. Test Case Summary
| Name | Objective | Precondition | Acceptance Criteria |
|------|-----------|--------------|---------------------|
| should count finished Runs only in the archive dialog, matching the Run history, given a Run still running | The dialog count equals `run_count` and the Run history | Test C with one running Run and no finished Run, or Test A with finished Runs only | Divergence 3 (BK-2241) |

## 2. ATC Contract
```typescript
// abridged: assertion messages omitted
@atc('BK-2187')
async readRunCountInArchiveDialog(args: { expectedRuns: number }): Promise<void> {
  const dialog = this.page.getByTestId('archive-test-dialog');
  await this.openByClick({ trigger: this.page.getByTestId('test-detail-archive'), opened: dialog });
  const copy = expectedRuns === 0
    ? /^No Run has been recorded against this Test\.$/
    : expectedRuns === 1
      ? /^1 Run has been recorded\. It is kept and stays readable\.$/
      : new RegExp(`^${expectedRuns} Runs have been recorded\\. They are kept and stay readable\\.$`);
  await expect(this.page.getByTestId('archive-test-runs')).toHaveText(copy);
  await this.page.getByTestId('archive-test-cancel').click();
  await expect(dialog).toBeHidden();
  await expect(this.page.getByTestId('test-archived-banner')).toBeHidden();
  await expect(this.page.getByTestId('test-detail-archive')).toBeVisible();
}
```
The ATC spec's plain click becomes `openByClick` (the dialog opens through a client handler on a server-rendered page, so a click before hydration is lost). The count is matched as the dialog's full sentence, anchored at both ends (`^` and `$`, the exact product copy) (`toContainText('2')` would match 12). The closing `test-detail-archive` visibility is the positive anchor that keeps "banner hidden" from passing on a page that stopped rendering. The dialog never confirms the archive.

## 3B. UI Details
Ids `test-detail-archive`, `archive-test-dialog`, `archive-test-runs`, `archive-test-cancel`, `test-archived-banner`. Zero copy `No Run has been recorded against this Test.`; otherwise `N Runs have been recorded. They are kept and stay readable.` (`1 Run has been recorded. It is kept and stays readable.`), product `testArchiveRunsCopy`. Run History tab: `test-tab-runs` (a link), `run-history-view`, `run-history-empty`, `run-history-row-<id>`, `run-history-total-<outcome>`. The count is the Test's `run_count` rendered with the page, so the Run mix must be final before navigation.

## 4. Assertions Split
### Fixed (inside ATC)
Dialog count (the full sentence, or the no-Run sentence) matches `expectedRuns`, visible before any confirm; cancel closes the dialog, leaves no archived banner and offers Archive again.
### Test-level (in test file)
Precondition: `RunsApi.readWorkspaceRuns` (since the Test creation, page-capped) holds exactly `running + finished` rows for the Test and exactly `running` of them with status `running` (positive control: the running Run exists, so 0 cannot come from a Run that was never started). After the ATC: `getTest.run_count` and the `listRunHistory` total equal `expectedRuns`; `archived_at` null. Then the page is reopened and the Run History tab is read through helpers, never a second ATC: with 2 finished Runs `expectRunHistoryRows({ runIds, passed: 2, failed: 0, aborted: 0 })` (ids from `listRunHistory`; both rows, exact row count, totals chips); with 0, `expectRunHistoryEmpty()` (positive anchor `run-history-view` visible, `run-history-empty` visible, zero `run-history-row-` rows, so it cannot pass on a page that did not render).

## 6. Technique-derivation check
| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| Divergence 3 | EP on Run mix | 1 parameterized |

| Parameterized ATC | Reduction applied | Rows after reduction |
|-------------------|-------------------|----------------------|
| readRunCountInArchiveDialog | none | 2 (`FINISHED_RUN_MIX_ROWS`: running only: 0; finished only: 2) |

A mixed row (finished plus running) is a stronger discriminator but is not a signed TC row, so it is not automated here.

## 7. Dependencies
- `TestSeedSteps.seedWithHistory({ finishedRuns })`, `startRunningRun`, `ensureEnvironment`
- `TestsApi.listRunHistory`
- Components: TestDetailPage (extended; helpers `expectRunHistoryRows`, `expectRunHistoryEmpty`)

## 8. Data Context
| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Running Run, never finished; finished Runs only | Generate | `POST /runs` and stop; `POST /runs` mark finish | test (per row) | `TestSeedSteps.teardown` aborts every started Run first (the running Run and every Run the seed finishes are registered at start) (`POST /runs/{id}/abort`, a 409 for an already closed Run is accepted only when the Run is no longer running), then archives the Tests. The abort runs after every assertion, so it never moves the count the test reads |

## 9. Checklist
- [x] readRunCountInArchiveDialog naming
- [x] One object param
- [x] void return
- [x] Fixed vs test-level split
- [x] Not duplicating an existing ATC
