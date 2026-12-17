
# 032 — Two Chefs, One Route

## Concept

Router::merge panics at startup if two merged routers claim the same path and method — a fail-fast duplicate check.

## Task

Write a test that builds two routers both claiming GET /dup, merges them inside std::panic::catch_unwind, and asserts the panic happens; then fix the clash by renaming one route and assert the merge succeeds.

## Starter

```rust
#[test]
fn duplicate_merge_panics() {
    // TODO: catch_unwind around the merge
}
```

## Hints

- catch_unwind needs the closure to be UnwindSafe; AssertUnwindSafe may help.
- The panic fires when merge runs, not when a request arrives.
- Keep the broken and fixed merges as two separate assertions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


