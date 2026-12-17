
# 070 — Links That Self-Destruct

## Concept

A TTL index (expireAfterSeconds) automatically deletes documents whose date field ages past the limit.

## Task

Shared bookmark links should self-destruct. Create a shareLinks collection with a TTL index so each link dies at its own expiresAt date, insert links with near and far expiry, and observe the short-lived one disappear (patience: the TTL thread is not instant).

## Starter

```javascript
// shareLinks: { token, url, expiresAt: Date }
// TODO: createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
// TODO: insert links expiring in 10s and 1h; poll for the short one
```

## Hints

- The field must hold a Date (or array of Dates); TTL deletion runs on a background thread roughly every 60 seconds.
- expireAfterSeconds: 0 with a date field set per-document gives per-document expiry times.
- TTL deletes are real deletes — change streams will see them (exercise 60 callback).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


