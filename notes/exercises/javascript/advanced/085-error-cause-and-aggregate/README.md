
# 085 — Error cause and AggregateError

## Concept

new Error(msg, { cause }) chains the underlying error; AggregateError bundles several failures into one.

## Task

Wrap a low-level JSON parse failure in a higher-level ConfigError that keeps the original as .cause, and log the full chain by walking causes. Then run three independent validations, collect their errors, and throw one AggregateError if any failed.

## Starter

```javascript
function loadConfig(text) {
  try { return JSON.parse(text); }
  catch (e) { /* TODO: throw new Error('bad config', { cause: e }) */ }
}
// TODO: catch and walk .cause chain; validations -> AggregateError
```

## Hints

- cause is a standard option property now — no manual assignment needed, though reading it is just error.cause.
- Walk the chain in a loop: while (err) { log; err = err.cause; }.
- AggregateError's constructor takes (errorsArray, message); its .errors holds the bundle.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


