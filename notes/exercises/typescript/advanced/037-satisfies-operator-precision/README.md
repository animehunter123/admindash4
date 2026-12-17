
# 037 — satisfies: Check Without Widening

## Concept

value satisfies Type validates a literal against a type while keeping its narrow inferred type, unlike an annotation which widens it.

## Task

Define a routes config object with satisfies Record<string, { path: string; admin?: boolean }>, then demonstrate a property only present on one entry still being accessible — something an annotated version would forbid — and comment the difference.

## Starter

```typescript
const routes = {
  home: { path: '/' },
  admin: { path: '/admin', admin: true },
} satisfies Record<string, { path: string; admin?: boolean }>; // TODO: use routes.admin.admin
```

## Hints

- With an annotation, routes.admin.admin errors as possibly missing on the union; with satisfies it does not.
- satisfies still catches a genuinely wrong shape — add a @ts-expect-error case.
- This is the modern way to write config tables and test fixtures.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


