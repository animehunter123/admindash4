
# 006 — Now With Angle Brackets

## Concept

axum::response::Html wraps a string so the response carries a text/html content type instead of text/plain.

## Task

Serve a home page for a cat café at GET / that returns real HTML: an <h1> with the café name and a short <p> about today's special. The browser must render it as a page, not display the tags as text — the cats insist on presentation.

## Starter

```rust
use axum::response::Html;

async fn home() -> Html<&'static str> {
    // TODO: wrap an HTML string in Html(...)
}
```

## Hints

- Without the Html wrapper the browser shows raw tags, because the content type says plain text.
- Html<T> works for both &'static str and String.
- Check the result with curl -i and look for content-type: text/html.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


