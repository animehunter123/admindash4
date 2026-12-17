
# 084 — A Garden, Pre-Planted

## Concept

Seeding state at startup means constructing the state value with initial contents before the server starts, so first requests already see data.

## Task

Build a quotes server whose state Vec starts with three quotes (author + text structs) inserted in main before serving. GET /quotes returns them all as Json; POST /quotes adds more. The seeded quotes must be indistinguishable from added ones in the response — the garden just starts pre-planted.

## Starter

```rust
#[derive(Clone, serde::Serialize, serde::Deserialize)]
struct Quote { author: String, text: String }

fn seed() -> Vec<Quote> {
    // TODO: three quotes
    todo!()
}
```

## Hints

- Construct state with seed() where the state value is created — not lazily in a handler.
- If seeding lives in a function, tests can call it too. Foreshadowing.
- Nothing about the handlers changes: they just read a Vec that happens to start non-empty.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


