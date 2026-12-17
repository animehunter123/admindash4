
# 066 — One Error to Represent Them All

## Concept

A thiserror enum with #[from] sqlx::Error converts repository failures into the app's own error type automatically.

## Task

Define AppError with variants for sqlx errors, a NotFound case and a Conflict case. Write a repository function returning Result<_, AppError> where the sqlx calls use plain ? and arrive converted, no map_err in sight.

## Starter

```rust
#[derive(thiserror::Error, Debug)]
enum AppError {
    #[error("database: {0}")]
    Db(#[from] sqlx::Error),
    // TODO: NotFound, Conflict variants
}
```

## Hints

- #[from] generates the From impl that makes ? do the conversion.
- Keep the sqlx variant's message honest but boring; the fancy wording belongs to the HTTP layer.
- thiserror is for library-style errors; anyhow (a later exercise) plays a different position.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


