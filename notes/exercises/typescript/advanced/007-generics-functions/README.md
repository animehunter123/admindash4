
# TypeScript 007 - Generic Functions

> Track: TypeScript · Exercise 7 of 25 · Hints only - no solutions.

## Concept

Generics <T> let a function work over any type while preserving it through the call: first<T>(arr: T[]): T | undefined returns the caller's element type, not any. Inference usually fills T in from arguments.

## Task

Write first<T>, last<T>, and mapArr<T, U>(arr: T[], fn: (x: T) => U): U[]. Call them on string[] and number[] and show the inferred return types in comments.

## Starter snippet

```typescript
function first<T>(arr: T[]): T | undefined {
  // TODO
  return undefined; // replace
}
// TODO: last, mapArr, calls
```

## Hints

- Return T | undefined for empty arrays - do not lie with T alone.
- Let inference work: annotate results only to check your expectation.

## Check yourself

Calls infer string/number correctly with no explicit type arguments needed.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


