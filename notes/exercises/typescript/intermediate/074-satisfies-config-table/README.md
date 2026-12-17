
# 074 — satisfies: Checked, Not Widened

## Concept

The satisfies operator validating a literal against a type without widening it.

## Task

Define a routes object literal checked with satisfies Record<string, string | string[]> so a typo'd value type fails, yet the literal's exact keys and value kinds stay narrow enough for later keyof tricks — validation without the widening hangover.

## Starter

```typescript
const routes = {
  home: '/',
  board: ['/panels/board', '/board'],
// TODO: close the literal with satisfies ...
};
```

## Hints

- satisfies checks assignability but keeps the inferred literal type.
- Contrast with annotating const routes: Record<...> — hover both and compare key types.
- A value of 42 in the object should fail the satisfies check.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


