
# 084 — Events With Names and Payloads

## Concept

SSE events can carry a name (event:) and a JSON data payload, letting one stream multiplex several message kinds.

## Task

Stream a short sequence alternating named events node-created and node-deleted whose data is JSON for a tiny Node struct, then verify the raw body text contains both event names and payloads.

## Starter

```rust
fn node_event(kind: &str, n: &Node) -> Event {
    // TODO: Event::default().event(kind).json_data(n) — or .data(...)
    todo!()
}
```

## Hints

- Event has .event(name) and .json_data(value) builder methods in recent Axum.
- Serializing manually with serde_json::to_string + .data() also works.
- Assert on the raw text/event-stream text; the wire format is the lesson.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


