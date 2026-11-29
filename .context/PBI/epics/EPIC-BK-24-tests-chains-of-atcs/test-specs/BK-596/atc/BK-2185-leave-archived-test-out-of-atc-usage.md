# ATC Spec: BK-2185 - ATC "used in" leaves out archived Tests

> Ticket: BK-2185 (TC46, regression of BK-2240)
> Component: AtcDetailPage (tests/components/ui/AtcDetailPage.ts), NEW (PR6)
> Type: UI - Verification
> Parent Story: BK-596

## 1. Test Case Summary
| Name | Objective | Precondition | Acceptance Criteria |
|------|-----------|--------------|---------------------|
| should leave an archived Test out of an ATC detail "used in" list and its count given the ATC is chained by it | Archived Tests are not offered as usage; list and count agree | ATC C chained by live Siblings S1, S2 and archived S3; ATC C live or archived | Divergence 1 (BK-2240) |

## 2. ATC Contract
```typescript
// abridged: assertion messages omitted
@atc('BK-2185')
async expectUsageOfLiveTestsOnly(args: {
  projectSlug: string
  workspaceId: string
  atcId: string
  state: 'live' | 'archived'
  liveTitles: string[]
  archivedTitle: string
}): Promise<void> {
  await this.goto({ projectSlug, workspaceId, atcId });
  if (state === 'archived') {
    await expect(this.page.getByTestId('atc-archived-banner')).toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
  }
  else {
    await expect(this.page.getByTestId('atc-editor-code')).toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
    await expect(this.page.getByTestId('atc-archived-banner')).toHaveCount(0);
  }
  const count = liveTitles.length;
  const usage = this.page.getByTestId('atc-usage');
  await expect(usage).toBeVisible({ timeout: CONTENT_TIMEOUT_MS });
  for (const title of liveTitles) {
    await expect(usage).toContainText(title);
  }
  await expect(this.page.getByTestId('atc-usage-count')).toHaveText(new RegExp(`^Used in ${count} ${count === 1 ? 'test' : 'tests'}$`));
  await expect(usage).not.toContainText(archivedTitle);
}
```
The ATC spec's `toContainText(String(n))` is too weak (it matches 12 for 2), so the count label is matched exactly (`atcUsageLabel`: `Used in N tests`, `Not used yet`). The state anchor runs first so the two partitions cannot silently render the same page.

## 3B. UI Details
Route `/projects/{slug}/atcs/{atcId}` (needs the active-workspace cookie); an archived ATC opens read-only through the same route (`ArchivedAtcDetail`). Ids: `atc-editor-code` (live and archived topbar), `atc-archived-banner`, `atc-usage`, `atc-usage-count`. The usage list rows have no test id, so the titles are asserted as text inside `atc-usage` (flagged). On the live page `atc-usage` renders only after a client fetch, so the absence check follows the positive waits (usage visible, live titles present, exact count) and cannot pass on a page that has not loaded; the archived page builds its usage server-side.

## 4. Assertions Split
### Fixed (inside ATC)
State anchor, usage visible, each live chaining Test listed, exact count of live Tests, archived Test absent.
### Test-level (in test file)
Archived sibling has `archived_at` not null and its chain holds the ATC id (the omission is not vacuous). Before the ATC state changes, `AtcsApi.readAtcUsage` gives `count` 2, `archived_count` 1 and `used_in` titles equal to the live set. For the archived row the ATC is then archived with `AtcsApi.archiveAtc` (`DELETE /atcs/{id}`, 204). The usage API answers 404 for an archived ATC by design, so it is read only before the archive and the 404 is not asserted here (it belongs to the ATC archive story BK-571).

## 6. Technique-derivation check
| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| Divergence 1 | EP on ATC state | 1 parameterized |

| Parameterized ATC | Reduction applied | Rows after reduction |
|-------------------|-------------------|----------------------|
| expectUsageOfLiveTestsOnly | none | 2 (`ATC_USAGE_ROWS`: ATC live, ATC archived) |

## 7. Dependencies
- `TestSeedSteps.seedIsolatedModule` (own ATC, so the usage is exactly this spec's three Tests), `seedInState` for S1 and S2 live and S3 archived on `isolated.arena`
- Components: AtcDetailPage NEW, AtcsApi `archiveAtc` NEW helper

## 8. Data Context
| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| ATC chained by 3 Tests, one archived | Generate | API | test (per row) | none beyond the shared teardown: the isolated module is archived; no sibling or ATC restore (the stimulus is not state to undo) |

## 9. Checklist
- [x] expectUsageOfLiveTestsOnly naming
- [x] One object param
- [x] void return
- [x] Fixed vs test-level split
- [x] Not duplicating an existing ATC
