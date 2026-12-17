
# 038 — Modules: Export the Goods

## Concept

Exporting and importing named bindings between TypeScript modules.

## Task

A bakery keeps its prices in one file and its till logic in another. Write the export declarations for a price constant and a Price type in the first module, and the matching import line you would write in the second.

## Starter

```typescript
// prices.ts — TODO: export the constant and the type
const loafPrice = 2.5;
type Price = number;
// till.ts — TODO: write the import for both
```

## Hints

- The export keyword can prefix a declaration directly.
- Types and values are imported with the same import syntax.
- A type-only import can be marked with the type keyword for clarity.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


