
# 031 — Optional? Not Anymore

## Concept

The -? modifier in mapped types removing optionality.

## Task

Write Definite<T> = { [K in keyof T]-?: T[K] } yourself (the engine behind Required), apply it to draft search options, and explain via a failing assignment why a missing scope no longer slips through.

## Starter

```typescript
type DraftOpts = { q?: string; scope?: string; limit?: number };
// TODO: Definite<T> using -?
```

## Hints

- The -? sits after the closing bracket of the key expression.
- Removing ? also removes undefined from the value union — check with a hover.
- Compare your Definite with Required<DraftOpts>: they should agree.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


