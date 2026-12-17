
# 012 — Sorting the Junk Drawer

## Concept

Generic grouping into Record<string, T[]> keyed by a derived string.

## Task

Write groupBy<T>(items: T[], keyFn: (item: T) => string): Record<string, T[]> and use it to bucket tree nodes by their parent folder name, keeping every bucket's element type exact.

## Starter

```typescript
type Item = { name: string; folder: string };
const items: Item[] = [];
// TODO: groupBy(items, i => i.folder)
```

## Hints

- Accumulate into a Record you build up; initialize missing buckets to [].
- The key function returns string even though T is generic — that asymmetry is fine.
- Push the item, not the key, into the bucket.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


