
# 059 — Take This File and Go

## Concept

A Content-Disposition: attachment header tells browsers to download the body as a named file instead of displaying it.

## Task

Build GET /export that returns a small CSV string (three rows of a reading list: title,pages) with headers making the browser download it as books.csv, including content-type text/csv. Curl -i to confirm both headers; the body is trivial, the headers are the entire trick.

## Starter

```rust
use axum::http::header;

async fn export() -> impl axum::response::IntoResponse {
    let csv = "title,pages\nDune,412\n";
    // TODO: attach content-type and content-disposition
    todo!()
}
```

## Hints

- content-disposition value looks like: attachment; filename="books.csv".
- A tuple of (headers-array, body) keeps this to a few lines.
- Escape the CSV newlines as \n inside the Rust string literal.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


