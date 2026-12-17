
# 069 — AbortController: Cancel Many

## Concept

One AbortSignal can be shared by many fetches so a single abort() cancels them all; signal.reason explains why.

## Task

Start three slow fetches sharing one controller's signal, abort after 300ms from a 'cancel all' path, and catch each AbortError distinctly from real failures. Then build a second controller per-request and show aborting it leaves the others running.

## Starter

```javascript
const controller = new AbortController();
// TODO: fetch three URLs with { signal: controller.signal }
// TODO: setTimeout(() => controller.abort(), 300)
// TODO: catch and check error.name === 'AbortError'
```

## Hints

- Pass the same signal object to every fetch you want grouped.
- signal.addEventListener('abort', ...) lets non-fetch work clean up too — try it with a timer.
- controller.abort(new Error('user canceled')) sets a custom signal.reason you can read in the catch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


