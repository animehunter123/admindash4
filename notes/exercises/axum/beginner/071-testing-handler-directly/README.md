
# 071 — No Server Required

## Concept

Handlers are plain async functions: a #[tokio::test] can call one directly and assert on the returned value without any HTTP.

## Task

Take any earlier handler that returns a String (your /greet/{name} logic works well) and write a #[tokio::test] that calls it with a sample name and asserts the exact greeting. Also test a handler returning a status tuple by asserting the status field. The server never starts; the test runs in milliseconds and still means something.

## Starter

```rust
#[tokio::test]
async fn greet_says_the_name() {
    // TODO: call the handler, assert the result
}
```

## Hints

- Path("x".to_string()) constructs the extractor value by hand for the call.
- tokio::test needs tokio's macros + rt features — the "full" feature you already have covers it.
- Run it with cargo test and watch it pass without binding any port.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


