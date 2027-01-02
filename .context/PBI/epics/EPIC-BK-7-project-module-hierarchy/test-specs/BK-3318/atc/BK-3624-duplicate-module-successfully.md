# ATC Spec: BK-3624. Create a clean copy of the whole active tree

> Component: `ModulesApi`. Story BK-3318 (AC1, AC2, AC9, AC14)

## Contract

```typescript
@atc('BK-3624')
async duplicateModuleSuccessfully(args: {
  source: SeededModuleTree['source']
  expected: { name: string, counts: ModuleDuplicateCounts }
}): Promise<[APIResponse, DuplicateModuleResponse, DuplicateModuleBody | undefined]>
```

Fixed: 201; `module.name`, `parent_module_id` and `description`; `counts` equal `expected.counts`.

## Rows (6)

| # | Caller | Tree |
|---|--------|------|
| 1 | member token | full |
| 2-6 | signed-in member, admin token, signed-in admin, owner token, signed-in owner | light: 1 sub-module, 1 Story, 2 ACs, 2 ATCs |

Full tree: "Checkout" in "Store" with two later siblings; 2 sub-modules, one with a child; 2 Stories, so that their order is checked, one in `ready_to_test` with a generated Jira key and 2 ACs, the other with a description and 1 AC that has one too; 2 ATCs, one with every field filled, both ACs bound, version 2 and a passed run.

## Test level, row 1

- The copy has a position above every sibling.
- Names, positions, order and nesting of Modules, Stories and ACs equal the source; no id is shared.
- The described Story and AC keep their descriptions in the copy, compared with literals.
- The copied Story is `draft` with `external_id` and `external_url` null. No product route writes `external_url`, so that half cannot fail today.
- Each copied ATC equals its source in title, layer, technique, priority, tags, steps and assertions. It is bound to the copied Story and ACs, with version 1 and status `unrun`.
- The source snapshot is equal before and after.
- One `module.duplicated` entry names the copy and "Checkout"; no entry has the id of a copied item.

Rows 2 to 6: counts and the activity entry. Their titles claim only that.
