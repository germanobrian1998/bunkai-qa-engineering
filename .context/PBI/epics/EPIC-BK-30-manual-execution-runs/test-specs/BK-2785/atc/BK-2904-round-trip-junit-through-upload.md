# ATC Spec: BK-2904 — The downloaded report round-trips through Upload CI results

> Ticket: BK-2904 (TC28), Story BK-2785
> Component: RunsApi (tests/components/api/RunsApi.ts)
> Type: API — Round trip (state change on a second resource)
> Parent Story: BK-2785 (AC11, AC12; I1-I4). Absorbs sprint TC29 BK-2905 (verdict per Run status on re-upload). Depends on BK-226 (Upload CI results)

## 1. Test Case Summary
| Name | Objective | Precondition | Acceptance Criteria |
|------|-----------|--------------|---------------------|
| should map every testcase to a chain step and give the new CI Run the verdict Passed or Failed per Run status when the downloaded file is uploaded to the same Test | The file the export writes is accepted by the ingestion that CI uses, with the right verdict | A closed Run of a Test whose chain has not changed since; the Member session | AC11, AC12 |

## 2. ATC Contract
```typescript
@atc('BK-2904')
async roundTripJunitThroughUpload(args: {
  runId: string
  testId: string
  environmentName: string
  expected: { verdict: 'passed' | 'failed', entryCount: number }
}): Promise<[APIResponse, RunUploadResponse]>
```
Fixed assertions:
- the download answers 200
- the upload of the exact downloaded bytes answers 201 (accepted)
- `run.report.entry_count` equals `expected.entryCount` (one testcase per chain position) and `run.report.unmapped_count` is 0
- no step of the new Run is `pending` (nothing left uncovered)
- the new Run has `executor_mode` `ci`, an id different from `runId`, `test_id` equal to `testId`
- `run.status` equals `expected.verdict`

## 3A. API Details
- Download: `GET /v1/runs/{id}/junit` (Member cookie session, a Member can read).
- Upload: `POST /v1/runs/uploads?test_id=<testId>&environment=<environmentName>` with the XML as the raw body and header `Content-Type: application/xml`; Member cookie session (run:execute scope applies to PATs only; a cookie Member is accepted). No CI context is sent (a cookie session cannot send it). `environmentName` is the NAME of the arena environment (`kata-bk596-env`), not its id.
- Response: `{ run }` with `report { file_name, entry_count, unmapped_count, unmapped[] }` and `atcs[].steps[].status`.
- Known behavior (sprint OBS-9, BK-226 and 0149): closing a Run settles pending steps to skipped; a CI upload marks every step of a failed position failed; a Passed Run with a never-executed step still re-uploads as Failed.
- Types come from `bun run api:sync` (the upload path is not in the committed types).

## 4. Assertions Split
### Fixed (inside ATC)
Section 2.
### Test-level (in test file)
The row table below supplies `expected.verdict` and `expected.entryCount` as literals. The test adopts nothing for teardown: the uploaded Run is created closed.

## 5. Code Template
```typescript
@atc('BK-2904')
async roundTripJunitThroughUpload(args: RoundTripArgs): Promise<[APIResponse, RunUploadResponse]> {
  const [download, xml] = await this.getJunit({ runId: args.runId });
  expect(download.status()).toBe(200);
  const [response, body] = await this.postUpload({ testId: args.testId, environmentName: args.environmentName, xml });
  expect(response.status()).toBe(201);
  expect(body.run.report?.entry_count).toBe(args.expected.entryCount);
  expect(body.run.report?.unmapped_count).toBe(0);
  const steps = body.run.atcs.flatMap(chained => chained.steps);
  expect(steps.filter(recorded => recorded.status === 'pending')).toEqual([]);
  expect(body.run.executor_mode).toBe('ci');
  expect(body.run.id).not.toBe(args.runId);
  expect(body.run.test_id).toBe(args.testId);
  expect(body.run.status).toBe(args.expected.verdict);
  return [response, body];
}
```

## 6. Technique-derivation check
| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC11, AC12 | EP on the Run status and result mix (passed plain, failed, skipped, aborted, passed with an unrun step) | 1 parameterized ATC, 5 rows |

BVA: N/A (the 500-position round trip is the Deferred BK-2909).

| Parameterized ATC | Reduction applied | Rows after reduction |
|---|---|---|
| roundTripJunitThroughUpload | none (the verdict differs per row but the action and the checks are the same; the verdict is the `expected` argument) | 5 |

Rows (literal; chain of 2 ATCs of 1 step each, `entryCount` 2, unless stated; "Close" is how the seeded Run ends):

| # | Run | Step marks | Close | `verdict` |
|---|-----|------------|-------|-----------|
| 1 | a Passed Run whose testcases are all plain | ATC1 passed, ATC2 passed | passed | passed |
| 2 | a Failed Run with one failure testcase | ATC1 passed, ATC2 failed ("Card form stays disabled") | failed | failed |
| 3 | a Run with one skipped testcase "Not run" | ATC1 passed, ATC2 pending | failed | failed |
| 4 | an Aborted Run | ATC1 passed, ATC2 pending | abort ("Build cancelled") | failed |
| 5 | a Passed Run finished with one step never executed | ATC1 passed, ATC2 pending | passed | failed |

Row 5 exercises the Passed-with-unrun corner; if staging refuses to finish it as Passed (a 0150 reading), that is a finding for the plan, not a silent change of the row.

## 7. Dependencies
- `seedClosedRun` (executor `human` through the Member session, marks and close as above) on a Test of two 1-step ATCs
- `RunsApi.getJunit`, `postUpload` (new helpers), the regenerated upload types
- BK-226 deployed on staging (the endpoint was exercised in sprint Stage 2); Jira status Ready For QA

## 8. Data Context
| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Module and two 1-step ATCs | Generate | `seedIsolatedModule({ stepCounts: [1, 1] })` | `beforeAll` | module archived |
| Test, closed Run per row | Generate | `seedClosedRun` | inside the test | Test archived (the uploaded Run is closed; nothing to abort) |
| Environment name | Discover | `TestSeedSteps.ensureEnvironment` of the arena Project, name read back from `seedClosedRun` | inside the test | none |

## 9. Checklist
- [ ] verb{Resource}{Scenario} naming
- [ ] Max 2 positional params (one object)
- [ ] Correct return type (tuple for API)
- [ ] Fixed vs test-level assertions split
- [ ] Not duplicating an existing ATC (BK-2904 free in the manifest)
- [ ] No comments in code; the file is uploaded byte for byte as downloaded, never rebuilt
