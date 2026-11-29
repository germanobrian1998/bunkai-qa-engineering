# ATC Spec: BK-2147 - Read a past Run of an archived Test in full

> Ticket: BK-2147 (TC8)
> Component: RunDetailPage (tests/components/ui/RunDetailPage.ts), NEW (PR6)
> Type: UI - Verification
> Parent Story: BK-596

## 1. Test Case Summary
| Name | Objective | Precondition | Acceptance Criteria |
|------|-----------|--------------|---------------------|
| should render every step of a past Run and list all Runs in the Run history given an archived Test | Archive never blanks Run evidence | Archived Test with 2 finished Runs, the second with a failed step | AC-04 #1, #2 |

## 2. ATC Contract
```typescript
// abridged: assertion messages omitted
@atc('BK-2147')
async readPastRunInFull(args: { projectSlug: string, workspaceId: string, run: SeededRun }): Promise<void> {
  await this.goto({ projectSlug, workspaceId, runId: run.id });
  await expect(this.page.getByTestId('runner-title')).toHaveText(run.title);
  await expect(this.page.getByTestId('runner-status')).toHaveText(run.verdict);
  for (const chained of run.atcs) {
    const card = this.page.getByTestId(`runner-atc-${chained.position}`);
    await expect(card).toContainText(chained.title);
    await expect(this.page.getByTestId(`runner-atc-verdict-${chained.position}`)).toHaveAttribute('data-status', STATUS_TOKEN[chained.status]);
    await expect(card.getByTestId(new RegExp(`^runner-step-${chained.position}-\\d+$`))).toHaveCount(chained.steps.length);
    for (const recorded of chained.steps) {
      const row = this.page.getByTestId(`runner-step-${chained.position}-${recorded.position}`);
      await expect(row).toContainText(recorded.content);
      await expect(row.locator('.dot')).toHaveAttribute('data-status', STATUS_TOKEN[recorded.status]);
    }
  }
}
```
`SeededRun` is `{ id, verdict: 'passed' | 'failed', title, atcs: ExpectedRunAtc[] }`, `ExpectedRunAtc` is `{ position, title, status, steps: { position, content, status }[] }` (`tests/data/types.ts`; statuses are `'passed' | 'failed'`). `STATUS_TOKEN` maps `passed` to `pass` and `failed` to `fail`, the tokens of the product's status dot. Expected values come from what the seed sent (the marks) and from the snapshot `POST /runs` returned (`atcs[].steps[].content`, `atc_title`, `test_title`), never from the page.

## 3B. UI Details
Route `/projects/{slug}/runs/{runId}` (needs the active-workspace cookie; `projectSlug` is display only). `goto` waits on `commit`, then on `runner-view` and `runner-title` (30 s), the Run page container and its first content element. Stable ids exist for the step rows (the TC refinement note "no data-testid for step rows" is stale): `runner-title`, `runner-status`, `runner-atc-<pos>`, `runner-atc-verdict-<pos>` (`data-status`), `runner-steps-<pos>`, `runner-step-<atcPos>-<stepPos>`. Gap: the step status has no test id; it is the `data-status` of the `.dot` span inside the step row (CSS class locator, flagged). The ATC badge `runner-atc-verdict-<pos>` is the stable cross-check. The step rows are keyed by position because the seeded chain repeats the scaffold ATC, so two ATC cards carry identical titles and step contents.

## 4. Assertions Split
### Fixed (inside ATC)
The page is the right Run (title, status), every chained ATC is listed with its recorded status, every step is listed with its content and its recorded status, and the step count per ATC equals the seeded count (a dropped step is caught).
### Test-level (in test file)
Precondition: `getTest` has `archived_at` not null and `run_count` 2, and the seeded expected ATCs hold exactly one step with status `failed` in the second Run and none in the first, so the failed-step claim cannot silently become all-passed. The ATC is called once per Run (second Run has its failed step: ATC position 2, step 1). `TestsApi.listRunHistory` ids equal both seeded ids and its statuses are `failed` and `passed`. `TestDetailPage.expectRunHistoryRows({ runIds, passed: 1, failed: 1, aborted: 0 })` clicks the Run History tab (`test-tab-runs`, a link, so a click before hydration is a native navigation), waits for every `run-history-row-<id>`, asserts exactly that many rows and the totals chips (`run-history-total-passed`, `run-history-total-failed`, `run-history-total-aborted`).

## 6. Technique-derivation check
| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC-04 #1, #2 | EP (single partition) | 1 |

Reduction: none. The loop over two Runs is a test-level repetition, not an EP split.

## 7. Dependencies
- `TestSeedSteps.seedRunHistory({ api, arena })` (chain of 2, one passed Run and one failed Run), `TestsApi.archiveTest`, `TestsApi.listRunHistory`
- Components: RunDetailPage NEW, TestDetailPage (`expectRunHistoryRows` NEW helper)

## 8. Data Context
| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| 2 finished Runs, one failed step | Generate | `POST /runs`, mark every step (position 2 step 1 `failed`), finish `failed` | test | Test ends archived (the archive is the stimulus and the shared teardown archives again) |

## 9. Checklist
- [x] readPastRunInFull naming
- [x] One object param
- [x] void return
- [x] Fixed vs test-level split
- [x] Not duplicating an existing ATC (RunsReportPage BK-1963, BK-1967, BK-1992 cover the report, not Run detail)
