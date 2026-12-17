
# Axum 011 - AppError: One Error Type for the App

> Track: Axum · Exercise 11 of 25 · Hints only - no solutions.

## Concept

Mature axum apps define one AppError enum implementing IntoResponse, with From impls for store/io/serde errors so ? works in handlers. This is admindash4's shape.

## Task

Define enum AppError { NotFound, BadInput(String), Internal }, implement IntoResponse mapping each to status+message, implement From<std::num::ParseIntError> for it, and write a handler using ? on a parse that can fail.

## Starter snippet

```rust
use axum::response::{IntoResponse, Response};
enum AppError { NotFound, BadInput(String), Internal }
// TODO: IntoResponse, From<ParseIntError>, handler
```

## Hints

- Log Internal details server-side; return a generic message to the client.
- Each From impl you add makes one more ? work in handlers.

## Check yourself

Bad input -> 400 with message, internal -> 500 generic, success path unchanged.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


