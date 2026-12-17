
# 055 — Errors with Names

## Concept

A custom error enum with one variant per failure mode, implementing Display and std::error::Error by hand, beats Stringly-typed errors.

## Task

Design a StoreError enum for a JSON bookmark store (Io, Parse, NotFound(id), Validation(String)) with hand-written Display messages a user could actually understand, and wire a load function to return it. Match on the variant in main to print different recovery advice per failure.

## Starter

```rust
use std::fmt;
#[derive(Debug)]
enum StoreError { NotFound(u64), Validation(String) /* TODO: Io, Parse */ }
// TODO: impl fmt::Display and std::error::Error by hand
```

## Hints

- Display messages should name the failing thing: the id, the field, the path.
- The Error trait needs Debug + Display; derive Debug, hand-write Display.
- Keep the underlying io::Error inside the variant so no information is lost.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


