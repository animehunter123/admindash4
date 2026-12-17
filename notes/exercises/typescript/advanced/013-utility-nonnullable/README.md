
# TypeScript 013 - Utility Types: NonNullable

> Track: TypeScript · Exercise 13 of 25 · Hints only - no solutions.

## Concept

NonNullable<T> removes null and undefined from a union - the type after a successful lookup/filter, e.g. turning (Bookmark | undefined) results into Bookmark values.

## Task

Implement function defined<T>(arr: (T | null | undefined)[]): NonNullable<T>[] filtering out nullish values with a type predicate, plus a variable typed NonNullable<string | null> assigned from a checked value.

## Starter snippet

```typescript
function defined<T>(arr: (T | null | undefined)[]): NonNullable<T>[] {
  // TODO: filter with a predicate using NonNullable
  return []; // replace
}
```

## Hints

- Array.filter needs a user-defined guard (x): x is NonNullable<T> to change the element type.
- NonNullable does not remove other falsy values ("" and 0 stay) - note that.

## Check yourself

defined([1, null, 2, undefined]) is typed number[] and returns [1,2].

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


