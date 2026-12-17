
# 051 — A Domain Type Learns HTTP Manners

## Concept

Implementing IntoResponse for your own struct centralizes how that type is rendered everywhere it is returned.

## Task

Define struct FlashPage { title: String, message: String } implementing IntoResponse as an HTML page with the message in a banner div, then return it from two different handlers with different messages.

## Starter

```rust
struct FlashPage { title: String, message: String }
// TODO: impl IntoResponse rendering an HTML string
```

## Hints

- Escape or trust the message deliberately — note your choice in a comment.
- Html(format!(...)) inside into_response does the heavy lifting.
- Both handlers returning FlashPage directly proves the centralization worked.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


