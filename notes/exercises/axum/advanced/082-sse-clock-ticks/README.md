
# 082 — Server-Sent Heartbeats

## Concept

Sse wraps a stream of Event values; each Event::default().data(...) becomes one text/event-stream message.

## Task

Build GET /ticks streaming a tick event every second for five ticks (data: the tick number) with keep-alive enabled, using async-stream or a futures unfold.

## Starter

```rust
use axum::response::sse::{Event, Sse};
async fn ticks() -> Sse<impl Stream<Item = Result<Event, Infallible>>> { todo!() }
```

## Hints

- tokio::time::interval drives the pacing inside the stream.
- Sse::new(stream).keep_alive(KeepAlive::default()) is the wrapper shape.
- In tests, read the body with a timeout — an endless stream hangs naive asserts.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


