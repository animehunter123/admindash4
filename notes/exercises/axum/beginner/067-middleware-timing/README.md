
# 067 — How Long Was I Waiting?

## Concept

Middleware can time the handler by recording an Instant before next.run and computing elapsed afterwards, then exposing it in a header.

## Task

Write timing middleware that measures how long each request took and adds an x-response-time-ms header with the whole milliseconds. Add a deliberately slow route using tokio::time::sleep for 100ms and a fast route, and confirm the header tells the truth about both.

## Starter

```rust
use std::time::Instant;
use axum::{extract::Request, middleware::Next, response::Response};

async fn timer(req: Request, next: Next) -> Response {
    let start = Instant::now();
    // TODO: run, measure, stamp header
    todo!()
}
```

## Hints

- start.elapsed().as_millis() gives the number after the response exists.
- tokio::time::sleep is the async sleep; std::thread::sleep would block a runtime thread — feel the difference in a comment.
- Headers must be inserted into the response after run() returns; there is no response before that.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


