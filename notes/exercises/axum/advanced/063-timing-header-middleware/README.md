
# 063 — How Long Was I Waiting?

## Concept

Timing middleware records Instant::now() before next.run and computes elapsed time to annotate the response.

## Task

Write middleware adding an x-response-time-ms header measured around next.run, apply it app-wide, and test the header exists and parses as a number (not its exact value).

## Starter

```rust
async fn timing(req: Request, next: Next) -> Response {
    let start = Instant::now();
    // TODO: run, measure, insert header
    todo!()
}
```

## Hints

- Response headers are mutated via response.headers_mut().insert(...).
- HeaderValue::from_str on the formatted milliseconds bridges String to header.
- Assert presence and parseability — timing values are flaky by nature.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


