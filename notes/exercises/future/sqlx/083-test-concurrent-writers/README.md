
# 083 — Concurrency, Tested Not Hoped

## Concept

Spawning concurrent tasks against one pool in a test verifies transaction and counter logic under real contention.

## Task

Turn the counter-race exercise into a regression test: spawn 8 tasks each incrementing the same bookmark's counter 25 times through your repository, await them all, and assert the final value is exactly 200. Run it ten times; flaky once means broken always.

## Starter

```rust
#[tokio::test]
async fn counter_survives_a_stampede() {
    // TODO: fixture bookmark, spawn tasks, join, assert 200
}
```

## Hints

- tokio::task::spawn plus a Vec of JoinHandles is the stampede machinery.
- The pool's max_connections caps real parallelism — a pool of 1 makes the test pass for the wrong reason; size it honestly.
- If it fails intermittently, the bug is in the increment's atomicity, not in the test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


