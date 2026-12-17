
# 091 — Last Call for In-Flight Requests

## Concept

A tokio::sync::watch or Notify signal shared via state lets handlers learn shutdown began and wrap up deliberately.

## Task

Add a watch::Receiver<bool> to state; a long-poll handler selects between a 30-second sleep and the watch flipping true, returning early with a 'shutting down' message; test the early return by flipping the sender.

## Starter

```rust
#[derive(Clone)]
struct AppState { shutdown: watch::Receiver<bool> }
async fn long_poll(State(s): State<AppState>) -> String {
    // TODO: tokio::select! { sleep vs s.shutdown.changed() }
    todo!()
}
```

## Hints

- tokio::select! races futures; the watch branch fires when the value changes.
- changed().await marks the value seen — borrow the receiver mutably via a clone dance or &mut local.
- Testing with the sender in hand avoids any real OS signals.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


