
# 056 — Two Kinds of No

## Concept

Extractor rejections (framework-level, pre-handler) and AppError (domain-level, in-handler) are separate error channels with different shapes.

## Task

In one small app, produce both: a Json rejection from a malformed body and an AppError::NotFound from a valid request for a missing id, and write a comment plus tests pinning the different status/body of each.

## Starter

```rust
// Routes: POST /nodes (Json body), GET /nodes/{id}
// TODO: one test per error channel
```

## Hints

- The rejection fires before your code; the domain error only from inside it.
- Malformed JSON is 400 from the extractor, unrelated to your AppError mapping.
- Pinning both in tests documents the API contract for future you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


