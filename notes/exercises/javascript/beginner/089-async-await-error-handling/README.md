
# 089 — async/await Error Handling

## Concept

In async functions, a rejected await throws, so try/catch handles async errors like sync ones.

## Task

An async loadUser(id) fetches a user from jsonplaceholder; for id 9999 the body is empty and response.ok is fine but the data is useless. Handle both a network failure and the empty-user case with try/catch plus an explicit check, always logging 'done' at the end.

## Starter

```javascript
async function loadUser(id) {
  // TODO: try { fetch, check, log user name }
  // TODO: catch { log a friendly error }
  // TODO: finally-style 'done' log
}
```

## Hints

- fetch does not reject on 404 — check response.ok or the shape of the data yourself.
- try/catch/finally in an async function mirrors the promise chain you already know.
- Return a fallback value from catch so callers always get something usable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


