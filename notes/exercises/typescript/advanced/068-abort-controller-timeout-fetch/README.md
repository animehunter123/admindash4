
# 068 — fetch With a Deadline

## Concept

AbortController plus setTimeout gives fetch a timeout; AbortSignal.timeout(ms) is the modern one-liner where available.

## Task

Write fetchWithTimeout<T>(url, ms, guard) combining an AbortController timer with your validated fetch, clearing the timer in a finally, and distinguishing a timeout abort from other errors in the thrown message.

## Starter

```typescript
async function fetchWithTimeout<T>(url: string, ms: number, guard: (x: unknown) => x is T): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  // TODO: fetch(url, { signal: ctrl.signal }), finally clearTimeout
}
```

## Hints

- The signal goes in fetch's second argument init object.
- An aborted fetch rejects with a DOMException named AbortError.
- finally is where clearTimeout belongs so fast responses do not leak timers.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


