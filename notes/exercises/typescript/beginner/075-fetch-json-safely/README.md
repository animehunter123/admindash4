
# 075 — Fetch, Then Validate

## Concept

Typed fetch handling: response JSON is unknown until validated by a guard.

## Task

A jokes endpoint returns an object with a string joke. Write an async function returning Promise of string that fetches, treats the JSON as unknown, validates it with a guard, and falls back to a default joke.

## Starter

```typescript
// TODO: write fetchJoke(): Promise<string> with validation
async function fetchJoke() {
  return 'a default joke';
}
```

## Hints

- await response.json() is effectively any — assign it to unknown first.
- Reuse the guard pattern from the API response exercise.
- Every failure path still owes the caller a string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


