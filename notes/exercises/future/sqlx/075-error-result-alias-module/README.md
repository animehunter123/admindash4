
# 075 — A Tidy Error Module

## Concept

A crate-level type alias (pub type Result<T> = Result<T, AppError>) plus conversion impls keeps signatures short and consistent.

## Task

Tidy the whole error story into one error.rs: the AppError enum, the Result alias, From<sqlx::Error> with smart mapping (RowNotFound -> NotFound), and IntoResponse. Refactor two earlier repository functions onto the alias and confirm their bodies lose every explicit map_err.

## Starter

```rust
// error.rs
// TODO: enum, alias, From impl with the RowNotFound special case, IntoResponse
pub type Result<T> = std::result::Result<T, AppError>;
```

## Hints

- Putting the RowNotFound translation inside From means every ? in the codebase gets it for free.
- Careful: automatic NotFound conversion is wrong for fetch_optional-style flows — note where you'd opt out.
- The module is done when a new repository function needs zero error imports beyond crate::error::Result.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


