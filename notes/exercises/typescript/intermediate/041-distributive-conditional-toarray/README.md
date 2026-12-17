
# 041 — One Type Walks In, Many Walk Out

## Concept

Distributive conditional types over union type parameters.

## Task

Write ToArray<T> = T extends unknown ? T[] : never and apply it to 'pin' | 'clone' to get ('pin'[] | 'clone'[]) — then wrap T in a tuple to stop distribution and compare the two results side by side.

## Starter

```typescript
// TODO: ToArray<T> distributive, and ToArrayWrapped<T> using [T] extends [unknown]
type A = ToArray<'pin' | 'clone'>;
```

## Hints

- A naked type parameter on the left of extends distributes over unions.
- Wrapping both sides in [ ] tuples is the standard distribution off-switch.
- Neither result is wrong — they answer different questions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


