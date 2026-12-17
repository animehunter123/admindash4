
# 070 — Cloning Is Cheap, Honest

## Concept

State extraction clones the Arc, not the data behind it — all clones point at one shared store.

## Task

Write a test that builds state, clones it into two routers (or handler calls), mutates through one clone, and asserts the change is visible through the other, with a comment explaining Arc semantics.

## Starter

```rust
#[tokio::test]
async fn clones_share_one_store() {
    // TODO: mutate via clone A, read via clone B
}
```

## Hints

- Arc::strong_count can prove how many owners exist at a moment.
- If the data were cloned instead, the second read would miss the change.
- This is why State<T> requires Clone but stays cheap in practice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


