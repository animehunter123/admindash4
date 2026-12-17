
# 075 — A Registry That Keeps Its Shape

## Concept

Using satisfies with a config type to preserve literal inference for lookups.

## Task

Build a panel registry literal satisfying PanelRegistry (each entry has a title and a load function), then write a lookup whose return type still knows each panel's exact title literal — the best of annotation and inference at one table.

## Starter

```typescript
type PanelDef = { title: string; load: () => void };
type PanelRegistry = Record<string, PanelDef>;
// TODO: const panels = { board: {...}, kanban: {...} } satisfies PanelRegistry
```

## Hints

- After satisfies, typeof panels keeps literal keys 'board' | 'kanban'.
- Missing load in one entry should fail; extra unknown keys in an entry should too.
- Indexing panels with a variable key widens again — note where precision ends.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


