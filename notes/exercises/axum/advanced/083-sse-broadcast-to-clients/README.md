
# 083 — One Announcement, Every Tab

## Concept

tokio::sync::broadcast fans one published event out to many SSE subscribers, each with its own receiver.

## Task

Keep a broadcast::Sender<String> in state; POST /announce publishes a message, GET /listen subscribes and streams each message as an SSE event, and a comment explains what lagged receivers see.

## Starter

```rust
#[derive(Clone)]
struct AppState { tx: broadcast::Sender<String> }
async fn listen(State(s): State<AppState>) -> Sse<impl Stream<Item = Result<Event, Infallible>>> { todo!() }
```

## Hints

- tx.subscribe() per connection, then BroadcastStream wraps the receiver.
- Broadcast channels are bounded — slow clients can hit Lagged errors.
- Test by announcing after subscribing; ordering is the tricky part.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


