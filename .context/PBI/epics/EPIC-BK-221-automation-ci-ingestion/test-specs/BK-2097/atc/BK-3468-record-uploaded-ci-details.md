# ATC Spec: BK-3468. Record exactly the CI details sent

> Component: `RunUploadsApi`. Story BK-2097 (AC2, AC3, AC5, AC6, AC14)

## Contract

```typescript
@atc('BK-3468')
async recordUploadedCiDetails(args: {
  upload: UploadRequest
  expected: CiDetailsRead
}): Promise<[APIResponse, RunUploadResponse]>
```

Fixed: 201; `run.executor_mode` is `ci`; `commit`, `branch`, `pipeline_name` and `pipeline_url` equal `expected`, `null` for each one not sent.
Test level: `getRun` returns the same four values.

## Rows (15)

Full set: `a1b2c3d`, `feature/checkout-discounts`, `nightly-regression`, `https://ci.acme.dev/p/42`.

| # | Sent | Stored |
|---|------|--------|
| 1 | the four details | as sent |
| 2-5 | each detail alone | that one, the rest `null` |
| 6 | commit, pipeline_url | those two |
| 7 | branch, pipeline_name | those two |
| 8 | commit, branch, pipeline_name | those three |
| 9 | none | four `null` |
| 10 | commit `A1B2C3D` | `a1b2c3d` |
| 11 | branch with outer spaces | trimmed |
| 12 | pipeline_name `  nightly  ` | `nightly` |
| 13 | branch `v2.4.0` | as sent |
| 14 | branch `release/v2+hotfix&x=1#é`, URL `https://ci.acme.dev/p/42?job=7&attempt=2#log` | as sent |
| 15 | 64 hex, 255 accented, 100 accented, a 2048-character https URL | as sent |

Row 14 fails if the helper stops encoding `+`, `&` or `#`.
