
# 070 — Importing Files That Are Not Code

## Concept

Ambient module declarations with wildcards for asset imports.

## Task

Write declarations so import logoUrl from './logo.svg' and import styles from './board.css' compile with sensible types (string URL for the asset), the way bundlers treat files TypeScript has never heard of.

## Starter

```typescript
// assets.d.ts
// TODO: declare module '*.svg' { const url: string; export default url; }
// TODO: same idea for '*.css' — what should its type be?
```

## Hints

- Wildcard module patterns use a single * in the module name string.
- The declared default export type is what importers receive.
- CSS imports for side effects can declare an empty module with no exports.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


