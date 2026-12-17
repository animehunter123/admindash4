
# Axum 018 - Redirects & Fallible Extractors

> Track: Axum · Exercise 18 of 25 · Hints only - no solutions.

## Concept

Redirect::to(url) returns redirect responses for post-then-go-there flows (save form -> back to page). Extractors can be made optional (Option<Json<T>>) or handled via Result<Json<T>, JsonRejection>.

## Task

Build POST /save that accepts Form data and returns Redirect::to("/board"). Then a POST /api/maybe taking Option<Json<NewNode>> that responds differently for body present vs absent.

## Starter snippet

```rust
use axum::response::Redirect;
// TODO
```

## Hints

- Redirect::to is the common case for form follow-ups.
- Option<Extractor> swallows the rejection - useful, but hides errors; note the trade-off.

## Check yourself

Save redirects (check Location with curl -i); maybe endpoint handles both cases.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


