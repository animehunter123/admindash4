
# 070 — Try Again, But Typed

## Concept

A generic retry helper wraps any () => Promise<T>, preserving T while adding attempt limits and backoff.

## Task

Write retry<T>(fn: () => Promise<T>, attempts: number, delayMs: number): Promise<T> with linear backoff, use it around a flaky fetchValidated call, and make it rethrow the last error after exhausting attempts.

## Starter

```typescript
async function retry<T>(fn: () => Promise<T>, attempts: number, delayMs: number): Promise<T> {
  // TODO: loop, catch, sleep, rethrow last
}
```

## Hints

- T is inferred entirely from fn's return — no explicit generics at the call site.
- A sleep helper (new Promise(r => setTimeout(r, ms))) is the delay primitive.
- Track the last caught error in a variable outside the loop for the final throw.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


