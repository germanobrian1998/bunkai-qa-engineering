# ATC Spec: BK-3639. Leave out and count the ATC that cannot keep its Story

> Component: `ModulesApi`. Story BK-3318 (AC5)

## Contract

```typescript
@atc('BK-3639')
async duplicateLeavingOutAtc(args: { moduleId: string, counts: ModuleDuplicateCounts }): Promise<[APIResponse, DuplicateModuleResponse, DuplicateModuleBody | undefined]>
```

Fixed: 201; `atcs_skipped` above 0; counts equal `counts`, which the test passes as modules 1, user_stories 1, acceptance_criteria 1, atcs 1, atcs_skipped 1.

## Rows (2)

Project `QA BK-3318 Module Duplicate`, workspace `QA Kata Test Lifecycle`.

| # | Module | ATC left out | Its Story |
|---|--------|--------------|-----------|
| 1 | `jungla-bk3318-tc17-atc` | `jungla-bk3318-tc17-stranded-atc` | active, in Module `jungla-bk3318-tc17-story` |
| 2 | `jungla-bk3318-tc18` | `jungla-bk3318-tc18-archived-story-atc` | archived, in the same Module |

## Test level

- Before the action, the Module and the ATC exist by name; otherwise `fixture broken: ...`.
- The copy holds only the other ATC, bound to the copied Story.
- The left-out ATC is still active in the source Module.
- Before the action, the active Modules of the Project and the newest activity entry are recorded. After the 201 the id of the copy is recorded, and teardown archives only that Module. When the ATC fails without returning it, teardown finds the copies made since the baseline by the same caller. Other new Modules next to the seed are printed, not archived.
