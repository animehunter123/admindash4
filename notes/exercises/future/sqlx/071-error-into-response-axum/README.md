
# 071 — Errors That Answer the Phone

## Concept

Implementing IntoResponse for AppError turns repository failures into correct HTTP statuses in Axum handlers.

## Task

Implement IntoResponse for your AppError: NotFound -> 404, Conflict -> 409, database errors -> 500 with a generic body. Then write a handler that simply returns Result<Json<Bookmark>, AppError> and lets the conversion do all the talking.

## Starter

```rust
impl axum::response::IntoResponse for AppError {
    fn into_response(self) -> axum::response::Response { todo!() }
}
// TODO: handler returning Result<_, AppError>
```

## Hints

- The body for 500s should say 'internal error', never the database's confession — log the detail server-side instead.
- (StatusCode, &'static str).into_response() is a handy building block inside your impl.
- Once this exists, handlers shrink to business logic plus ? — that is the entire point.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


