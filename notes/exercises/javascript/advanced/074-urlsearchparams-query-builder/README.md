
# 074 — URLSearchParams Query Builder

## Concept

URLSearchParams builds and edits query strings with encoding handled, including repeated keys via append.

## Task

Write buildQuery(filters) that turns { q, tags: ['a','b'], page } into a correctly encoded query string with repeated tag keys, skipping null/empty values. Then parse a given query string back and read all values of a repeated key with getAll.

## Starter

```javascript
function buildQuery(filters) {
  // TODO: URLSearchParams; append for arrays; skip empties
}
// TODO: parse '?tag=x&tag=y&q=a b' and log getAll('tag') plus q
```

## Hints

- set() replaces a key; append() adds another value under the same key.
- Encoding is automatic: spaces become '+', '&' in values is escaped — log to see it.
- Object.entries plus a loop keeps the builder generic over any filter shape.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


