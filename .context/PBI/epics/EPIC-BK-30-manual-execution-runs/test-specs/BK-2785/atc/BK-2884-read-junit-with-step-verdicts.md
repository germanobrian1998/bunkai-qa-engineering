# ATC Spec: BK-2884 — Verdict, totals and failure text of the downloaded file

> Ticket: BK-2884 (TC8), Story BK-2785
> Component: RunsApi (tests/components/api/RunsApi.ts)
> Type: API — Verification (decision table)
> Parent Story: BK-2785 (AC5, AC6, AC7; 5.0, 5.4). Absorbs sprint TC10 BK-2886 (suite counts) and TC11 BK-2887 (failure lines)

## 1. Test Case Summary
| Name | Objective | Precondition | Acceptance Criteria |
|------|-----------|--------------|---------------------|
| should decide each testcase from its steps, count tests, failures and skipped and write one failure line per failed step | The serializer's rule order holds: any failed step gives a failure, else any blocked step gives skipped "Blocked", else all passed gives a plain testcase, else skipped "Not run" | A closed Run whose ATCs hold the row's step combination; a PAT with `atc:read` | AC5, AC6, AC7 |

## 2. ATC Contract
```typescript
@atc('BK-2884')
async readJunitWithStepVerdicts(args: { runId: string, expected: JunitVerdictExpectation }): Promise<[APIResponse, string]>
```
```typescript
type JunitCaseExpectation =
  | { kind: 'passed' }
  | { kind: 'failure', lines: string[] }
  | { kind: 'skipped', message: 'Blocked' | 'Not run' };
interface JunitVerdictExpectation {
  cases: JunitCaseExpectation[]
  totals: { tests: number, failures: number, skipped: number }
}
```
Fixed assertions:
- status 200 and the body is well-formed XML
- exactly one `testsuite`, `testcase` count equals `expected.cases.length`, in chain order
- plain: no child element; failure: one `failure` child whose `message` split on the line break equals `expected.lines` (no other child); skipped: one `skipped` child with `message` equal to `expected.message` (no `failure`)
- suite `tests`, `failures`, `skipped` equal `expected.totals` and `errors="0"`; the file holds no `error` element

## 3A. API Details
- Request: `GET /v1/runs/{id}/junit` with the Bearer PAT `atc:read` of the fixture used to call.
- Response: the XML text (`[APIResponse, string]`, the body read as text, see plan D6). The failure line break is the character reference `&#10;` in the bytes; the parsed attribute is asserted after decoding (confirm decoding in the `junitReport` unit test).

## 4. Assertions Split
### Fixed (inside ATC)
Section 2.
### Test-level (in test file)
Nothing. The Examples table below is the test: each row seeds its Run and passes the literal expectation.

## 5. Code Template
```typescript
@atc('BK-2884')
async readJunitWithStepVerdicts(args: { runId: string, expected: JunitVerdictExpectation }): Promise<[APIResponse, string]> {
  const [response, xml] = await this.getJunit({ runId: args.runId });
  expect(response.status()).toBe(200);
  const parsed = parseJunit(xml);
  expect(parsed.cases).toHaveLength(args.expected.cases.length);
  args.expected.cases.forEach((expectedCase, index) => {
    expect(parsed.cases[index]).toMatchObject(toCaseShape(expectedCase));
  });
  expect(parsed.suite).toMatchObject({ ...args.expected.totals, errors: '0' });
  expect(parsed.hasErrorElement).toBe(false);
  return [response, xml];
}
```

## 6. Technique-derivation check
| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC5, AC6, AC7 | EP (always) + Decision Table (step combination x result) | 1 parameterized ATC, 11 rows |

BVA: N/A (the 2,000 character cut is the Deferred BK-2893).

Two reduction axes: the Decision Table reduces the data rows inside the one ATC; EP does not split it because every row has the same action (download) and the same outcome class (a verdict per testcase).

| Parameterized ATC | Reduction applied | Rows after reduction |
|---|---|---|
| readJunitWithStepVerdicts | Decision Table (rules: failed wins, then blocked, then all passed, else not run) | 11 rows (the signed table) |

Rows (literal; note `N` = "Card form stays disabled"; chain = the ATC with the stated number of steps; "pending" = never marked; close = how the Run is closed):

| # | Chain (steps per ATC) | Step marks | Close | Testcases | Failure lines | Totals (tests, failures, skipped) |
|---|-----------------------|------------|-------|-----------|---------------|-----------------------------------|
| 1 | 1 ATC, 3 steps | passed, passed, passed | passed | plain | none | 1, 0, 0 |
| 2 | 1 ATC, 3 steps | failed (N), passed, passed | failed | failure | "Step 1 failed: N" | 1, 1, 0 |
| 3 | 1 ATC, 2 steps | failed (N), pending | failed | failure | "Step 1 failed: N" | 1, 1, 0 |
| 4 | 1 ATC, 2 steps | failed (N), blocked | failed | failure | "Step 1 failed: N" | 1, 1, 0 |
| 5 | 1 ATC, 3 steps | blocked, passed, passed | failed | skipped "Blocked" | none | 1, 0, 1 |
| 6 | 1 ATC, 2 steps | blocked, pending | failed | skipped "Blocked" | none | 1, 0, 1 |
| 7 | 1 ATC, 3 steps | passed, passed, pending | failed | skipped "Not run" | none | 1, 0, 1 |
| 8 | 1 ATC, 1 step | pending | failed | skipped "Not run" | none | 1, 0, 1 |
| 9 | 3 ATCs of 1 step each | ATC1 passed; ATC2 failed (N); ATC3 blocked | failed | plain, failure, skipped "Blocked" | "Step 1 failed: N" on ATC2 | 3, 1, 1 |
| 10 | 1 ATC, 2 steps | passed, failed (N) | failed | failure | "Step 2 failed: N" | 1, 1, 0 |
| 11 | 1 ATC, 3 steps | failed ("A"), failed (no note), failed ("B") | failed | failure | "Step 1 failed: A", "Step 2 failed", "Step 3 failed: B" (3 lines, in order) | 1, 1, 0 |

Closing choice: rows with no failed or blocked step that are not row 1 close as `failed` so the Run closes without relying on the Passed-with-unrun corner (that corner is BK-2904 row 5). Closing settles pending steps to skipped (migration 0149); the serializer reads the settled state, so "never executed" rows still produce "Not run".

## 7. Dependencies
- `TestSeedSteps.seedIsolatedModule({ stepCounts: [1, 2, 3] })` once in `beforeAll`; `seedClosedRun` per row picks the ATC ids by step count
- `RunFixtureSteps.mintBearer` for the `atc:read` PAT; `RunsApi.markStep` extended with `note`
- `tests/utils/junitReport.ts` (`parseJunit`)

## 8. Data Context
| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Module and ATCs of 1, 2, 3 steps | Generate | `seedIsolatedModule` | `beforeAll` | module archived in `afterAll` |
| Test and closed Run per row | Generate | `seedClosedRun` | inside the test | Test archived in `afterAll` |
| `atc:read` PAT | Generate | `mintBearer` | `beforeAll` | revoked in `afterAll` |

## 9. Checklist
- [ ] verb{Resource}{Scenario} naming
- [ ] Max 2 positional params
- [ ] Correct return type (tuple for API)
- [ ] Fixed vs test-level assertions split
- [ ] Not duplicating an existing ATC (BK-2884 free in the manifest)
- [ ] No comments in code; the note text is a literal in the table, never derived from the response
