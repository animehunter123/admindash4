
# 065 — A Pocket Zod, Handmade

## Concept

Validator combinators (string(), number(), object({...}), arrayOf(...)) are functions returning guards, composed to describe whole payloads.

## Task

Build tiny combinators sString, sNumber, sArrayOf and sObject producing guard functions with a shared Guard<T> type, compose a nodeGuard from them, and show a payload failing on one nested field.

## Starter

```typescript
type Guard<T> = (x: unknown) => x is T;
const sString: Guard<string> = (x): x is string => typeof x === 'string';
// TODO: sNumber, sArrayOf<T>(g: Guard<T>), sObject<S extends Record<string, Guard<unknown>>>
```

## Hints

- sObject's return type needs mapped inference: { [K in keyof S]: GuardedValue<S[K]> } — start simpler with a cast inside.
- Each combinator's runtime is a few lines; the types are the exercise.
- This is deliberately how real schema libraries are shaped — feel the pattern.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


