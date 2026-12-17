
# 019 — Costume Changes

## Concept

The same text bytes mean different things under different content types; the content-type header tells the client how to interpret the body.

## Task

Serve the identical string "<b>soup</b>" from two routes: GET /as-html wraps it in Html so browsers render bold soup, GET /as-text returns it plainly so the tags show. Curl -i both and write a comment explaining what the client saw differently and which header caused it.

## Starter

```rust
use axum::response::Html;

async fn as_html() -> Html<&'static str> { todo!() }
async fn as_text() -> &'static str { todo!() }
```

## Hints

- The body bytes are identical; only one header differs.
- curl -i is the tool that makes the invisible visible here.
- Plain &str responses default to text/plain; charset=utf-8.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


