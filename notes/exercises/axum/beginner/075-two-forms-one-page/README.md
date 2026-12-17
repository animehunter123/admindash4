
# 075 — Two Doors on One Wall

## Concept

Multiple forms on one page simply POST to different routes; the page is static while each handler owns one action.

## Task

Build a tiny control panel page at GET /panel with two forms: one POSTing a city name to /panel/weather, one POSTing a city name to /panel/time. Each POST handler replies with a hard-coded but city-aware sentence. One wall, two doors, no JavaScript harmed.

## Starter

```rust
async fn panel() -> axum::response::Html<&'static str> { todo!() }
#[derive(serde::Deserialize)]
struct CityForm { city: String }
// TODO: weather + time POST handlers taking Form<CityForm>
```

## Hints

- The form's action attribute is what routes each submission — the browser does the dispatching.
- Both handlers can share one form struct since the fields match.
- GET /panel itself never changes; only the responses differ.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


