
# 064 — Pulling the Plug Politely

## Concept

AbortController and AbortSignal typing for cancellable fetches.

## Task

Write searchWithCancel(q: string, signal: AbortSignal): Promise<string[]> passing the signal into fetch, and a small driver that aborts the previous search when a new keystroke arrives — yesterday's query need not finish its sentence.

## Starter

```typescript
// TODO: searchWithCancel(q, signal) using fetch(url, { signal })
const ctrl = new AbortController();
// ctrl.abort() cancels; ctrl.signal is the AbortSignal
```

## Hints

- fetch's init object accepts signal directly — no wrapper type needed.
- An aborted fetch rejects with a DOMException named 'AbortError'; check err.name.
- Type the driver state as AbortController | undefined and abort defensively.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


