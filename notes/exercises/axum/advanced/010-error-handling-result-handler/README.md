
# Axum 010 - Error Handling: Result Handlers

> Track: Axum · Exercise 10 of 25 · Hints only - no solutions.

## Concept

A handler returning Result<T, E> works if E: IntoResponse. This separates happy path from error mapping - handlers stay readable, errors stay HTTP-shaped.

## Task

Write GET /nodes/{id} returning Result<Json<Node>, StatusCode>: find in a hard-coded vec, Err(StatusCode::NOT_FOUND) when absent. Then upgrade the error to (StatusCode, String) so the 404 carries a message.

## Starter snippet

```rust
// TODO: handler returning Result<_, (StatusCode, String)>
```

## Hints

- ok_or / ok_or_else turn Option into Result neatly.
- The Err type just needs IntoResponse - tuples qualify.

## Check yourself

Existing id -> 200 JSON; missing id -> 404 with your message.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


