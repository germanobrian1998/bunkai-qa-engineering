# ATC Spec: BK-3470. Give the four details on the Confirm step

> Component: `RunsReportPage`. Story BK-2097 (AC1, AC8)

## Contract

```typescript
@atc('BK-3470')
async uploadResultsWithCiDetails(args: {
  slug: string
  workspaceId: string
  testId: string
  environmentName: string
  xml: string
  details: Required<CiDetails>
}): Promise<string>
```

Steps: open the runs view, open the dialog, pick the Test, the environment and the file, wait for the mapping, continue, fill the four fields, create.
Fixed: the create request (`/runs/uploads?`, never `/uploads/preview`) answers 201; the dialog closes. Returns the run id of that answer.
Test level, by API: the history of the Test holds exactly that run; `getRun` returns `executor_mode` `ci` and the four values as typed.

The file is an in-memory buffer (`report.xml`). The Test and its environment exist before the page loads, because the dialog lists what the page loaded.
