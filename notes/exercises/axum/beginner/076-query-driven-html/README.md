
# 076 — A Page That Listens

## Concept

Query parameters can drive rendered HTML, turning one route into a small family of pages selected by the URL.

## Task

Build GET /card?name=...&color=... rendering a greeting-card page: the name in an <h1>, and the color used as the heading's inline style color. Missing parameters fall back to "friend" and "black" via Option fields. One route, infinite cards, zero of them appropriate for actual occasions.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Card { name: Option<String>, color: Option<String> }

async fn card(axum::extract::Query(c): axum::extract::Query<Card>) -> axum::response::Html<String> { todo!() }
```

## Hints

- unwrap_or_else on each Option supplies the friendly defaults.
- Inline style="color: {color}" inside the format! string is all the CSS this needs.
- Try a nonsense color — browsers ignore invalid CSS values silently, a free lesson in client trust.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


