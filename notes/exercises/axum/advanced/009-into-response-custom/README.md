
# Axum 009 - Custom IntoResponse Types

> Track: Axum · Exercise 9 of 25 · Hints only - no solutions.

## Concept

Any type implementing IntoResponse can be a handler return value - the way to give a domain type (a rendered page, a widget) an HTTP form. Maud Markup already implements it in admindash4's stack.

## Task

Define struct Page(String) implementing IntoResponse to return its string as text/html, and use it as the return type of two handlers.

## Starter snippet

```rust
use axum::response::{IntoResponse, Response};
struct Page(String);
// TODO: impl IntoResponse for Page
```

## Hints

- Inside into_response, delegate: build headers with content-type html and return (headers, self.0).into_response().
- Keep the type tiny - it is an adapter, not a store.

## Check yourself

Both handlers return content-type text/html via Page.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


