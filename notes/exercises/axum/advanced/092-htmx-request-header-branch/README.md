
# 092 — Full Page or Just the Good Bit?

## Concept

HTMX sends an HX-Request: true header; branching on it lets one URL serve a full page to browsers and a fragment to HTMX swaps.

## Task

Build GET /board that returns a complete HTML page normally but only the board-list fragment when HX-Request is true, with tests asserting the fragment lacks <html> and the page contains it.

## Starter

```rust
async fn board(headers: HeaderMap) -> Html<String> { todo!() }
// TODO: headers.get("hx-request") branch
```

## Hints

- Header presence, not its exact value, is the usual check.
- Build the fragment as a variable reused inside the full page to avoid duplication.
- This dual-use handler is exactly how admindash-style apps stay simple.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


