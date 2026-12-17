
# 083 — One State to Hold It All

## Concept

Real apps bundle everything shared into one state struct — collections, counters, config — rather than juggling several states.

## Task

Design one AppState struct containing a RwLock<Vec<String>> of notes, an AtomicUsize total_requests, and a String app_name. Wire two handlers: GET / increments nothing but reports app_name plus the current request count, and middleware-free POST /notes adds a note. Increment total_requests inside the GET handler itself for now. One struct, three kinds of shared data, zero globals.

## Starter

```rust
struct AppState {
    notes: std::sync::RwLock<Vec<String>>,
    total_requests: std::sync::atomic::AtomicUsize,
    app_name: String,
}
type Shared = std::sync::Arc<AppState>;
```

## Hints

- Wrapping the struct in Arc and putting locks INSIDE the fields beats Arc<Mutex<WholeStruct>> — handlers lock only what they touch.
- State<Shared> where Shared = Arc<AppState> is the standard shape you will see in real Axum code.
- Deriving Clone is unnecessary on AppState itself because the Arc is what gets cloned.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


