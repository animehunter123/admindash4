
# 028 — Conditional Types: Is It a List?

## Concept

T extends U ? X : Y picks a type by assignability, the basis of most type-level programming.

## Task

Define Flatten<T> = T extends readonly (infer U)[] ? U : T, use it in a function signature flattenOne<T>(value: T): Flatten<T>, and add type-level test assignments proving Flatten<string[]> is string and Flatten<string> is string.

## Starter

```typescript
type Flatten<T> = T extends readonly (infer U)[] ? U : T;
// TODO: Equal<A,B> helper or plain assignments as compile-time tests
```

## Hints

- infer inside the condition declares a new type variable on the spot.
- A common test trick: const check: Flatten<string[]> = 'x' must compile, = 1 must not.
- Distribution over unions happens automatically for naked T — note it in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


