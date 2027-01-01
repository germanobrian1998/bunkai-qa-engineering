# ATC Spec: BK-3687. Duplicate a Module from the Explorer

> Component: `ProjectExplorerPage`. Story BK-3318 (AC12, AC13)

## Contract

```typescript
@atc('BK-3687')
async duplicateFromMenu(args: {
  slug: string
  workspaceId: string
  moduleId: string
  expectedName: string
}): Promise<string>
```

Fixed: `ctx-duplicate` enabled; the name field holds `expectedName` and has the focus; the POST answers 201; the dialog closes; the toast is exactly `Created "<expectedName>" with 1 sub-module, 1 user story, 2 acceptance criteria and 2 ATCs.`; the row of the new id has `aria-current="true"`. Returns the new id.

## Rows (5)

| # | Role | Sibling state | Name |
|---|------|---------------|------|
| 1-3 | member, admin, owner | no copy | Checkout (copy) |
| 4 | member | active "Checkout (copy)" | Checkout (copy 2) |
| 5 | member | archived "Checkout (copy)" | Checkout (copy 2) |

## Test level

After a reload the copy, its sub-module and its Story are listed, and the API returns the same Module.
