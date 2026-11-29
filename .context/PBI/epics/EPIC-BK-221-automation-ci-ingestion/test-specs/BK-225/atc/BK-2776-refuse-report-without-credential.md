# ATC Spec: BK-2776 — Report refuses a caller without a valid credential

> Ticket: BK-2776 (TC33), Story BK-225
> Component: RunsApi (tests/components/api/RunsApi.ts)
> Type: API — Negative (authentication on a read)
> Parent Story: BK-225 (report endpoint access; complements BK-1982, the scope gate)

## 1. Test Case Summary
| Name | Objective | Precondition | Acceptance Criteria |
|------|-----------|--------------|---------------------|
| should answer 401 unauthorized and return no run data when the runs report is called without a valid credential | The route enforces authentication before any data read | A project with finished runs (the `main` run fixture) | Route contract: `getAuth(ctx)` before the RPC; 401 from the shared principal resolver |

## 2. ATC Contract
```typescript
@atc('BK-2776')
async refuseReportWithoutValidCredential(args: { projectId: string, expectedMessage: string }): Promise<[APIResponse, ErrorEnvelope]>
```
Fixed assertions:
- status 401
- `error.code` is `unauthorized` and `error.message` equals `expectedMessage`
- body has no `items`, `totals`, `scope` or `next_cursor`

## 3A. API Details
- Request: `GET /v1/projects/{id}/runs/report`, sent from an API context with no storage state (no cookie).
- Partitions (one ATC, same outcome, parameterized):

| Partition | Caller | `expectedMessage` |
|---|---|---|
| no credential | anonymous context, no Authorization header | `Authentication required.` |
| invalid bearer | anonymous context plus `Authorization: Bearer bk_pat_<12>.<40>` (well-formed, never issued, so it reaches the prefix lookup and the hash compare instead of the shape check) | `Invalid token.` |

- Both messages were observed on staging on 2026-11-29 (`lib/api/principal.ts`, `lib/api/middleware/bearer.ts`).

## 4. Assertions Split
### Fixed (inside ATC)
Section 2.
### Test-level (in test file)
- none beyond the ATC: the outcome is the refusal itself. The project id is the real `main` fixture project, so a leak would be data from a project that has runs.

## 5. Code Template
```typescript
@atc('BK-2776')
async refuseReportWithoutValidCredential(args: { projectId: string, expectedMessage: string }): Promise<[APIResponse, ErrorEnvelope]> {
  const [response, body] = await this.apiGET<ErrorEnvelope>(this.reportPath(args.projectId));
  expect(response.status()).toBe(401);
  expect(body.error.code).toBe('unauthorized');
  expect(body.error.message).toBe(args.expectedMessage);
  for (const key of ['items', 'totals', 'scope', 'next_cursor']) {
    expect(body).not.toHaveProperty(key);
  }
  return [response, body];
}
```

## 6. Steps support
`RunFixtureSteps.openAnonymousApi(): Promise<ApiFixture>` returns an `ApiFixture` on a fresh request context with no storage state, tracked for disposal in `teardown()`. The invalid-bearer row calls `setAuthToken` on it with a faker-generated value.
