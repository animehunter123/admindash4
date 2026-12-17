
# 058 — Polite Notes for Robots

## Concept

Serving fixed text at a well-known path with an explicit text/plain content type is the simplest form of static content.

## Task

Serve GET /robots.txt returning a two-line robots file ("User-agent: *" and "Disallow: /secret-snacks") with a plain-text content type, using a (HeaderMap or content-type tuple) so the type is explicit rather than defaulted. Search engines will probably ignore your snack rules, but you will have been correct, which is its own reward.

## Starter

```rust
async fn robots() -> impl axum::response::IntoResponse {
    // TODO: body + explicit text/plain content type
    todo!()
}
```

## Hints

- Returning ([(CONTENT_TYPE, "text/plain")], body) attaches headers via a small array tuple.
- axum::http::header::CONTENT_TYPE is the constant for the header name.
- A &str body would default to text/plain anyway — the exercise is making it deliberate.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


