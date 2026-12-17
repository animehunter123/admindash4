
# 080 — The Builder That Chains Itself

## Concept

Fluent interfaces returning this for chainable typed builders.

## Task

Build class SearchQueryBuilder with where(clause), limit(n), and build() each returning this (or the builder type), so a search panel can chain .where(...).limit(...).build() in one breath.

## Starter

```typescript
class SearchQueryBuilder {
  // TODO: private clauses: string[]; where(c: string): this; limit(n: number): this; build(): string
}
```

## Hints

- Returning this preserves subclass types; returning the class name does not.
- build() is the terminal operation returning the plain string.
- Private state accumulates across the chain — where pushes, limit stores.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


