
# TypeScript 024 - Async Types: Promises, Errors & Timeouts

> Track: TypeScript · Exercise 24 of 25 · Hints only - no solutions.

## Concept

Async fns return Promise<T>; errors are not in the type (any thrown value). Typing async code means precise Promise types, Promise.all tuple inference, and racing timeouts with clear result types.

## Task

Write: async function loadAll(): Promise<[string[], Bookmark]> using Promise.all on two stubbed fetches (tuple type preserved), withTimeout<T>(p: Promise<T>, ms: number): Promise<T> using Promise.race with a rejecting timer, and a caller handling rejection with try/catch narrowing the unknown error to Error for .message.

## Starter snippet

```typescript
// Declare fetchTitles / fetchBookmark from earlier exercises.
// TODO
```

## Hints

- Promise.all on distinct promises in an array literal preserves a tuple type.
- catch variable is unknown under strict - narrow with instanceof Error.

## Check yourself

loadAll's tuple is correctly typed; withTimeout is generic over T.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


