
# 049 — Cache Me If You Can

## Concept

Response::builder assembles status, headers and body step by step for responses tuples express awkwardly.

## Task

Write a handler returning a builder-made response: status 200, cache-control: no-store, an x-app-version header with a constant version, and a JSON body — then unwrap safely instead of panicking where you can.

## Starter

```rust
const VERSION: &str = "0.1.0";
async fn versioned() -> Response {
    // TODO: Response::builder()...body(Body::from(...))
    todo!()
}
```

## Hints

- builder().header(k, v) chains; body() finishes and returns a Result.
- Map the builder error into a 500 response rather than unwrap in real code.
- Compare in a comment when you would pick the tuple form instead.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


