# ATC Spec: BK-2891 — Text safety of the downloaded file

> Ticket: BK-2891 (TC15), Story BK-2785
> Component: RunsApi (tests/components/api/RunsApi.ts)
> Type: API — Negative / Security (output encoding)
> Parent Story: BK-2785 (AC10; 10.1, 10.2; E6). Adjacent bug BK-2913 (a lone surrogate cannot be seeded: that row is excluded)

## 1. Test Case Summary
| Name | Objective | Precondition | Acceptance Criteria |
|------|-----------|--------------|---------------------|
| should keep readable text unchanged and strip characters XML forbids for markup, DOCTYPE, quotes with line breaks, control characters and U+FFFE | A step note can never produce a malformed or injectable file | A closed Run whose step 1 failed with the row's note; a PAT with `atc:read` | AC10 |

## 2. ATC Contract
```typescript
@atc('BK-2891')
async readJunitWithEscapedText(args: { runId: string, expected: JunitTextExpectation }): Promise<[APIResponse, string]>
```
```typescript
interface JunitTextExpectation {
  failureText: string
  rawFragment: string
  forbiddenRaw: string[]
}
```
Fixed assertions:
- status 200; the body is well-formed XML (`isWellFormed`)
- the bytes hold no `<![CDATA[` and no `<!DOCTYPE`
- the bytes contain `expected.rawFragment` (the failure message exactly as written in the attribute, with entities and character references)
- the bytes contain none of `expected.forbiddenRaw` (the raw forbidden characters or markup)
- the parsed `failure` message of the single failing testcase equals `expected.failureText` (decoded)

## 3A. API Details
- Request: `GET /v1/runs/{id}/junit` with the Bearer `atc:read` PAT.
- The note is sent through `RunsApi.markStep({ note })` as JSON, so control characters travel as `\uXXXX` escapes and arrive as the real characters (sprint evidence: rows observed on staging).
- Source rules (`lib/runs/junit-export.ts`): `attribute()` escapes `& < > " '` and writes tab, line feed and carriage return as `&#9;`, `&#10;`, `&#13;`; `stripNonXml` removes U+0000 to U+0008, U+000B, U+000C, U+000E to U+001F, U+007F, lone surrogates, U+FFFE and U+FFFF. The note is trimmed before the failure line is built, so no row starts or ends with whitespace.

## 4. Assertions Split
### Fixed (inside ATC)
Section 2.
### Test-level (in test file)
Nothing; the table below is the test. All strings are literals.

## 5. Code Template
```typescript
@atc('BK-2891')
async readJunitWithEscapedText(args: { runId: string, expected: JunitTextExpectation }): Promise<[APIResponse, string]> {
  const [response, xml] = await this.getJunit({ runId: args.runId });
  expect(response.status()).toBe(200);
  expect(isWellFormed(xml)).toBe(true);
  expect(xml).not.toContain('<![CDATA[');
  expect(xml).not.toContain('<!DOCTYPE');
  expect(xml).toContain(args.expected.rawFragment);
  for (const forbidden of args.expected.forbiddenRaw) {
    expect(xml).not.toContain(forbidden);
  }
  const failing = parseJunit(xml).cases.filter(testcase => testcase.failure !== undefined);
  expect(failing).toHaveLength(1);
  expect(failing[0].failure).toBe(args.expected.failureText);
  return [response, xml];
}
```

## 6. Technique-derivation check
| AC | Technique fired | ATCs produced |
|----|-----------------|---------------|
| AC10 | EP on the character class of the note (markup, DOCTYPE, quotes with line break, whitespace controls, forbidden controls, 0x7F, U+FFFE and U+FFFF) | 1 parameterized ATC, 7 rows |

BVA: N/A (the length cuts are the Deferred TC17 and the dropped TC16).

| Parameterized ATC | Reduction applied | Rows after reduction |
|---|---|---|
| readJunitWithEscapedText | none (one row per class; same action and same two-sided outcome "kept as written" or "stripped") | 7 |

Rows (literal; the failure line is `Step 1 failed: <note>`):

| # | Note sent | `rawFragment` in the bytes | `failureText` (decoded) | `forbiddenRaw` |
|---|-----------|----------------------------|-------------------------|----------------|
| 1 | `<b>Tom & "Jerry"</b>, 'quotes', Camión Ñandú é` | `Step 1 failed: &lt;b&gt;Tom &amp; &quot;Jerry&quot;&lt;/b&gt;, &apos;quotes&apos;, Camión Ñandú é` | `Step 1 failed: <b>Tom & "Jerry"</b>, 'quotes', Camión Ñandú é` | `<b>Tom` |
| 2 | `<!DOCTYPE html>` | `Step 1 failed: &lt;!DOCTYPE html&gt;` | `Step 1 failed: <!DOCTYPE html>` | `<!DOCTYPE` |
| 3 | `He said "stop"` LF `"now"` | `Step 1 failed: He said &quot;stop&quot;&#10;&quot;now&quot;` | `Step 1 failed: He said "stop"` LF `"now"` | none |
| 4 | `a` TAB `b` LF `c` CR `d` | `Step 1 failed: a&#9;b&#10;c&#13;d` | `Step 1 failed: a` TAB `b` LF `c` CR `d` | none |
| 5 | `a` 0x08 `b` 0x0B `c` 0x1F `d` | `Step 1 failed: abcd` | `Step 1 failed: abcd` | 0x08, 0x0B, 0x1F |
| 6 | `a` 0x7F `b` | `Step 1 failed: ab` | `Step 1 failed: ab` | 0x7F |
| 7 | `a` U+FFFE `b` U+FFFF `c` | `Step 1 failed: abc` | `Step 1 failed: abc` | U+FFFE, U+FFFF |

Open point for the Code spike: whether `fast-xml-parser` decodes `&#10;`, `&#9;` and `&#13;` in attribute values (rows 3 and 4 `failureText`); the `junitReport` unit test pins it. If it does not, those two rows assert the raw fragment only and the decoded text is checked with the parser's `processEntities` option or a small decode in the util (never in the ATC).

## 7. Dependencies
- `seedClosedRun` with one ATC (2 or more steps) and `steps: [[{ status: 'failed', note }, ...]]`, closed `failed`
- `tests/utils/junitReport.ts` (`parseJunit`, `isWellFormed`); `RunsApi.markStep` `note`

## 8. Data Context
| Precondition | Pattern | Source | Placement | Cleanup |
|--------------|---------|--------|-----------|---------|
| Module and ATC | Generate | `seedIsolatedModule({ stepCounts: [2] })` | `beforeAll` | module archived |
| Test and closed Run per row | Generate | `seedClosedRun` | inside the test | Test archived |
| `atc:read` PAT | Generate | `mintBearer` | `beforeAll` | revoked |

## 9. Checklist
- [ ] verb{Resource}{Scenario} naming
- [ ] Max 2 positional params
- [ ] Correct return type (tuple for API)
- [ ] Fixed vs test-level assertions split
- [ ] Not duplicating an existing ATC (BK-2891 free in the manifest)
- [ ] No comments in code; forbidden characters written with `String.fromCodePoint` or escapes in the data table, never pasted raw
