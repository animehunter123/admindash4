
# 050 — HTML or JSON? Read the Accept Header

## Concept

Content negotiation inspects the Accept header to choose a representation when no framework helper is doing it for you.

## Task

Write GET /node/{id} that returns Json when Accept mentions application/json and an Html detail page otherwise, reading the header manually, with one test per branch.

## Starter

```rust
async fn show(headers: HeaderMap, Path(id): Path<u64>) -> Response { todo!() }
// TODO: branch on headers.get(header::ACCEPT)
```

## Hints

- Convert the header value to a string and use contains("application/json").
- Return Response (not impl IntoResponse sugar) so both branches share one type.
- Missing Accept should fall back to HTML — browsers send messy Accept values.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


