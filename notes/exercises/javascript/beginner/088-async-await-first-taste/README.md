
# 088 — async/await First Taste

## Concept

An async function returns a promise; await pauses it until a promise resolves, reading top-to-bottom.

## Task

Rewrite your coin-flip caller as an async function using await instead of .then, and rewrite a fetch of one post (id 1) from jsonplaceholder with await response.json(). Log both results in order.

## Starter

```javascript
async function playAndRead() {
  // TODO: await flipCoin() from the earlier exercise (recreate it if needed)
  // TODO: await fetch for post 1 and log its title
}
playAndRead();
```

## Hints

- await only works inside an async function (or a module's top level).
- The value await gives you is the resolved value, not the promise.
- Lines after an await run after the promise settles — order your logs to prove it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


