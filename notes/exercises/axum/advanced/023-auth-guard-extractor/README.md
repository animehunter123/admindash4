
# Axum 023 - Custom Extractor: Auth Guard

> Track: Axum · Exercise 23 of 25 · Hints only - no solutions.

## Concept

Implementing FromRequestParts makes a type usable as a handler argument that runs checks first - a RequireLogin guard that rejects before the handler body runs. This is the clean version of checking in every handler.

## Task

Implement struct RequireLogin with FromRequestParts that succeeds when an x-token: demo header is present and otherwise returns 401. Use it as an argument in two handlers; write no check inside the handlers themselves.

## Starter snippet

```rust
use axum::{extract::FromRequestParts, http::{request::Parts, StatusCode}};
struct RequireLogin;
// TODO: impl FromRequestParts + two guarded handlers
```

## Hints

- FromRequestParts (not FromRequest) because it does not consume the body.
- The associated Rejection type is what becomes the response on failure.

## Check yourself

Both handlers are protected by adding one argument; unguarded routes stay open.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


