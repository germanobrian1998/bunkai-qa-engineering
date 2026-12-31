# ATC Spec: BK-3479. Refuse an invalid detail and name its field

> Component: `RunUploadsApi`. Story BK-2097 (AC4, AC6)

## Contract

```typescript
@atc('BK-3479')
async refuseUploadWithInvalidDetail(args: {
  upload: UploadRequest
  field: keyof CiDetails
  secrets?: string[]
}): Promise<[APIResponse, ErrorEnvelope]>
```

Fixed: 422; `error.code` is `validation_failed`; `error.details.field` equals `field`; no entry of `secrets` appears in the raw answer.
Test level: the history of the Test is empty after each row.

## Rows (21)

| Partition | Rows |
|-----------|------|
| Format or scheme | commit `zz!` and `zzzzzzz` (valid length, so only the hexadecimal rule can refuse it); pipeline_url `javascript:alert(1)`, `ftp://ci.acme.dev/p/42`, `ci.acme.dev/p/42` |
| Credentials | pipeline_url with user and secret; with user only |
| Empty | `""` in each of the four fields |
| Only spaces | three spaces in each of the four fields |
| Control characters | commit, branch and pipeline_url with a line feed inside; branch with a carriage return; branch with U+2028; pipeline_name ending in U+0007 |

The user and secret are made-up literals that no error message contains.
