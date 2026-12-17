
# 092 — Fetch Retry with Backoff

## Concept

Retrying failed requests with exponential backoff and jitter balances resilience against hammering a server.

## Task

Write fetchWithRetry(url, { retries: 3, baseDelay: 300 }) that retries on network errors and 5xx responses (not on 4xx), doubling the delay each attempt with a little random jitter, and throwing the last error after exhaustion. Demonstrate against endpoints you force to fail, logging each attempt's delay.

## Starter

```javascript
async function fetchWithRetry(url, { retries = 3, baseDelay = 300 } = {}) {
  // TODO: loop attempts; classify failure; sleep with backoff + jitter
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// TODO: call against a failing URL and log the attempt timeline
```

## Hints

- 4xx means the request itself is wrong — retrying cannot help, so fail fast.
- Delay for attempt k is baseDelay * 2**k plus jitter; cap it if you add a maxDelay.
- Keep the last caught error and throw it at the end so callers see the real cause.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


