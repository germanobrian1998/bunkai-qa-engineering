# ATC Spec: BK-2150 - Traceability keeps an archived Test as evidence

> Ticket: BK-2150 (TC11)
> Component: TraceabilityPage (tests/components/ui/TraceabilityPage.ts), NEW (PR6)
> Type: UI - Verification
> Parent Story: BK-596

## 1. Test Case Summary
| Name | Objective | Precondition | Acceptance Criteria |
|------|-----------|--------------|---------------------|
| should keep an archived Test with Runs as evidence in Story traceability, marked Archived | An archived but bound Test is evidence, never an authoring gap | Test chains the two ATCs of a story and has finished Runs; archived | AC-05 5.1 |

## 2. ATC Contract
```typescript
// abridged: assertion messages omitted
@atc('BK-2150')
async expectArchivedTestAsEvidence(args: {
  projectSlug: string
  workspaceId: string
  storyId: string
  testTitle: string
  rows: { atcId: string, atcTitle: string }[]
}): Promise<void> {
  await this.goto({ projectSlug, workspaceId, storyId });
  for (const { atcId, atcTitle } of rows) {
    const row = this.page.getByTestId(`traceability-atc-row-${atcId}`);
    await expect(row).toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
    await expect(row).toContainText(atcTitle);
    await expect(row).toContainText(testTitle);
    await expect(row.getByTestId('traceability-test-archived')).toBeVisible();
    await expect(row.getByTestId('chain-placeholder-pill')).toHaveCount(0);
    await expect(row).not.toContainText('No test written yet');
    await expect(row.getByText('Pass', { exact: true })).toBeVisible();
  }
}
```
The ATC spec's `atcTitles: string[]` and `getByRole('row')` are replaced: rows are `div`s keyed by the ATC id, so the signature carries `atcId` and `atcTitle` per row, plus the workspace id for the active-workspace cookie. The ATC title is asserted inside the row as a cross-check of the id.

## 3B. UI Details
Route `/projects/{slug}/traceability?story={storyId}` (needs the active-workspace cookie). `goto` waits on `commit` only: `traceability-chain-view` is visible for every payload state (zero ACs, zero coverage, full chain), so it is not a content anchor. The content wait is the row test id `traceability-atc-row-<atcId>` (30 s); the page streams behind `traceability-loading`. Ids: `traceability-atc-row-<atcId>`, `traceability-test-archived`, `chain-placeholder-pill` (the same pill carries "No test written yet", "Awaiting test" and "No run recorded yet", so its absence is asserted, which is stronger than one string). Gap: the latest-run chip has no test id; the ATC asserts its text `Pass` inside the row (copy-dependent, flagged; the product maps `passed` to `Pass` in `RUN_STATE_LABEL`).

## 4. Assertions Split
### Fixed (inside ATC)
Per row: visible, names the ATC and the Test, carries the archived marker, shows no placeholder pill and no "No test written yet", shows the latest Run result `Pass`.
### Test-level (in test file)
Before the archive, `GET /projects/{id}/traceability?story=` (typed `StoryTraceabilityPayload`, `StructureApi.readStoryTraceability`) lists both ATCs of the story with the Test chaining them, `test.archived_at` null and `latest_run.run_id` the seeded Run (positive control that the payload reflects state). After `TestsApi.archiveTest`, the same payload still lists the Test (`test.id`) and the same `latest_run.run_id` under BOTH ATCs with `test.archived_at` not null. The row ids and titles passed to the ATC come from that payload.

## 6. Technique-derivation check
| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC-05 5.1 | EP (single partition: archived Test with Runs) | 1 |

The never-run variant (5.2) is BK-2182, Deferred. Reduction: none.

## 7. Dependencies
- `TestSeedSteps.seedIsolatedModule({ atcCount: 2 })` (returns `userStoryId` and `atcIds`, two ATCs under one criterion), `seedWithHistory({ atcIds, finishedRuns: 1 })` (a Test chaining the two distinct ATCs)
- Components: TraceabilityPage NEW, StructureApi `readStoryTraceability`

## 8. Data Context
| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Story, 2 ATCs bound to its criterion, Test with one finished passed Run | Generate | `StructureApi`, `AtcsApi`, `TestsApi`, `RunsApi` | test | Test ends archived; the isolated module is archived by the shared teardown |

## 9. Checklist
- [x] expectArchivedTestAsEvidence naming
- [x] One object param
- [x] void return
- [x] Fixed vs test-level split
- [x] Not duplicating an existing ATC
