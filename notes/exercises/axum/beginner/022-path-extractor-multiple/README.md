
# 022 — Two Names, One URL

## Concept

A Path tuple like Path<(String, String)> extracts several segments from one route pattern in order.

## Task

Build GET /versus/{a}/{b} returning "<a> vs <b>: who wins? You decide." Test /versus/pirates/ninjas. The two combatants arrive as one tuple — resist the urge to write two extractors; a route has only one Path.

## Starter

```rust
use axum::extract::Path;

async fn versus(Path((a, b)): Path<(String, String)>) -> String {
    todo!()
}
```

## Hints

- Two Path parameters in one handler is an error; the tuple is the way.
- Order in the tuple matches order in the pattern, left to right.
- Each tuple element can have its own type, e.g. (String, u32).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


