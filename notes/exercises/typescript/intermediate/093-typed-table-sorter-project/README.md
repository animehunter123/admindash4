
# 093 — Mini-Project: Sort by Any Column

## Concept

Mini-project: generic sorting keyed by keyof with comparable value narrowing.

## Task

Write sortBy<T, K extends keyof T>(rows: T[], key: K, dir: 'asc' | 'desc'): T[] handling string and number columns, then sort board posts by title and by count with the same function — one sorter to rule the Manage tables.

## Starter

```typescript
// TODO: sortBy(rows, key, dir) — copy the array, compare T[K] values
const posts = [{ title: 'B', count: 3 }, { title: 'A', count: 10 }];
```

## Hints

- Copy before sorting: Array.prototype.sort mutates, and callers rarely expect that gift.
- Compare with < and > after confirming both values share a comparable kind.
- Values that are neither string nor number need a policy — String() fallback or skip; pick one and type it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


