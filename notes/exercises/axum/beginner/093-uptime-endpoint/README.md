
# 093 — How Long Have You Been Awake?

## Concept

Storing an Instant in state at startup lets handlers report process uptime, since Instant supports elapsed() at any later moment.

## Task

Put an Instant::now() captured in main into your state struct, and build GET /uptime returning "up for N seconds" using the stored instant's elapsed(). Curl it twice a few seconds apart and watch N grow — the server's first and only party trick involving time.

## Starter

```rust
struct State2 { started: std::time::Instant }
// TODO: State<Arc<State2>> handler reporting started.elapsed().as_secs()
```

## Hints

- Instant is Copy and thread-safe to read — no lock needed for a value that never changes.
- Capture the instant BEFORE serving starts so uptime means process uptime.
- as_secs() truncates; that is fine for a party trick.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


