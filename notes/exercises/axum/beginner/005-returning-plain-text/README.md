
# 005 — Just the Text, Thanks

## Concept

Handlers can return String as well as &'static str; both become a text/plain response body.

## Task

Write a handler for GET /fortune that builds its answer at runtime: pick a fortune from a small array using the current second of the system clock, and return it as an owned String. Static text is fine for signs; fortunes should feel at least slightly fated.

## Starter

```rust
use std::time::{SystemTime, UNIX_EPOCH};

async fn fortune() -> String {
    let fortunes = ["A bug will fix itself. It will not.", "You will ship on a Friday. Bold."];
    // TODO: pick one by clock second and return it as a String
}
```

## Hints

- SystemTime::now().duration_since(UNIX_EPOCH) gives you seconds to index with.
- Modulo the array length keeps the index in bounds.
- Returning String instead of &str changes nothing on the wire — the response looks identical.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


