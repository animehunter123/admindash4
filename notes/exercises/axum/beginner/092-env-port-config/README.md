
# 092 — The Port Is a Rumor

## Concept

Reading configuration from environment variables with std::env keeps ports and settings out of the source code.

## Task

Make your server read its port from the PORT environment variable, defaulting to 3000 when unset or unparseable. Print the chosen address at startup. Run it three ways (unset, PORT=4000, PORT=banana) and confirm the first two listen correctly and the third falls back instead of crashing — configuration should bend, not break.

## Starter

```rust
fn port() -> u16 {
    // TODO: env::var("PORT"), parse, unwrap_or(3000)
    todo!()
}
```

## Hints

- env::var returns Result; .ok() plus .and_then(|s| s.parse().ok()) chains the fallback neatly.
- The bind address becomes format!("127.0.0.1:{}", port()) or a SocketAddr built from parts.
- unwrap_or on the final Option is where the default lives.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


