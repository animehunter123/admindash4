
# 059 — Errors That Explain Themselves

## Concept

thiserror's #[error(transparent)] and #[from] attributes generate Display and From impls, shrinking hand-written error boilerplate.

## Task

Rewrite a hand-rolled AppError using thiserror: derive Error, give each variant an #[error("...")] message, mark the io variant #[from], and confirm a handler still compiles using bare ? on an io call.

## Starter

```rust
use thiserror::Error;
#[derive(Error, Debug)]
enum AppError {
    // TODO: variants with #[error(...)] and one #[from]
}
```

## Hints

- #[from] on a variant generates the From impl you wrote by hand before.
- IntoResponse is still yours to write — thiserror only covers Error/Display.
- Compare line counts before and after in a comment; feel the win.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


