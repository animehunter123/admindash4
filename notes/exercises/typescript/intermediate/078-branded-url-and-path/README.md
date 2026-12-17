
# 078 — URLs Shall Not Pass as Paths

## Concept

Multiple branded string types preventing cross-assignment.

## Task

Brand both Url and FilePath as strings, write openUrl(u: Url) and readFile(p: FilePath), and show the compiler stopping you from feeding a downloaded file path to the browser opener at 2 a.m.

## Starter

```typescript
// TODO: Url and FilePath branded types + constructors
// TODO: openUrl(u: Url), readFile(p: FilePath)
```

## Hints

- Give each brand a distinct literal tag so the brands cannot merge.
- Constructors are validation gates: check '://' for URLs, reject it for paths, or similar.
- Two different brands over the same base type are mutually unassignable — verify both directions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


