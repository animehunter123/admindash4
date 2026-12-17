
# 055 — Fishing Strings From Soup

## Concept

Inline type-guard predicates narrowing mixed arrays via filter.

## Task

From a (string | number | null)[] of raw tag input, produce a clean string[] using filter with an explicit (x): x is string predicate — then notice why the version without the predicate keeps the union type.

## Starter

```typescript
const raw: (string | number | null)[] = ['rust', 42, null, 'axum'];
// TODO: const tags: string[] = raw.filter(...)
```

## Hints

- The predicate's return type must be x is string, not boolean.
- typeof x === 'string' is the runtime test inside.
- Assign the result to an explicitly string[] variable to prove the narrowing happened.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


