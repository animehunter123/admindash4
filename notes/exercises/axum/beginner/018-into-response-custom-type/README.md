
# 018 — Dress Up Your Own Type

## Concept

Implementing IntoResponse for your own type lets handlers return it directly, converting it into a response in one place.

## Task

Define a struct WeatherReport { summary: String } and implement IntoResponse for it so it renders as the text "Forecast: <summary>". Then a handler GET /weather simply returns a WeatherReport. All the response-shaping logic must live in the impl, not the handler.

## Starter

```rust
use axum::response::{IntoResponse, Response};

struct WeatherReport { summary: String }

impl IntoResponse for WeatherReport {
    fn into_response(self) -> Response { todo!() }
}
```

## Hints

- Inside into_response you can return a plain String's into_response() — reuse, don't rebuild.
- The impl consumes self, so move the summary out rather than cloning.
- The handler's return type is just WeatherReport; no Json, no tuple.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


