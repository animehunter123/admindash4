
# Axum 008 - Responses: Status Codes & Headers

> Track: Axum · Exercise 8 of 25 · Hints only - no solutions.

## Concept

Handlers control status and headers via tuples: (StatusCode, headers, body), impl IntoResponse, or Response builders. Header names use typed constants from axum::http::header.

## Task

Make three handlers: one returning 201 with a body, one returning a custom header x-app: admindash with its body, and one returning 404 with a plain-text explanation (not the default empty body).

## Starter snippet

```rust
use axum::http::{StatusCode, header};
// TODO
```

## Hints

- Tuples implement IntoResponse in order: status, headers, body.
- Return type can be impl IntoResponse when branches return different shapes - or unify with .into_response().

## Check yourself

Each endpoint shows its intended status/header in curl -i.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


