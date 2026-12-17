
# 037 — Is It an Array? Ask the Type

## Concept

Conditional types: T extends unknown[] ? true : false.

## Task

Write IsArray<T> as a conditional type and test it on a tags list (true), a single tag (false), and a search-index payload, because sometimes the type itself needs to answer a yes/no question.

## Starter

```typescript
// TODO: type IsArray<T> = T extends unknown[] ? true : false
type A = IsArray<string[]>;
type B = IsArray<string>;
```

## Hints

- The condition checks T against a pattern with extends.
- The branches are types, not values — true and false here are literal types.
- Try IsArray<string[] | number> later and notice distribution peeking in.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


