
# 054 — An Error With a Business Card

## Concept

A custom error enum implementing IntoResponse centralizes how an app turns failures into status codes and messages.

## Task

Define enum AppError { NotFound, BadInput(String) } and implement IntoResponse for it, mapping NotFound to 404 "not found" and BadInput to 400 with its message. Then write GET /potions/{name} over a fixed two-potion list: known names return the potion, unknown names return Err(AppError::NotFound), and the name "boom" returns BadInput. Handlers return Result<_, AppError> and never mention status codes.

## Starter

```rust
use axum::{http::StatusCode, response::{IntoResponse, Response}};

enum AppError { NotFound, BadInput(String) }

impl IntoResponse for AppError {
    fn into_response(self) -> Response { todo!() }
}
```

## Hints

- Match on self inside into_response and return (status, message).into_response() for each arm.
- The handler decides WHICH error; the impl decides what it looks like on the wire.
- This separation is the pattern real Axum apps grow into — admire it briefly, then move on.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


