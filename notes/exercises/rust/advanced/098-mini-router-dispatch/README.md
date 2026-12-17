
# 098 — Mini-Project: A Router Without a Framework

## Concept

Routing is matching: split a path into segments, match on (method, segments) tuples, and return a Response value — frameworks automate exactly this.

## Task

Write a tiny router for a bookmark app: routes GET /, GET /board, GET /nodes/{id}, POST /nodes/{id}/delete, and a 404 fallback, dispatching to handler functions that take a &Store-ish struct and return (status, body) pairs. Parse {id} as u64 and return 400 for a non-numeric id on a matched shape.

## Starter

```rust
fn route(method: &str, path: &str) -> (u16, String) {
    let segs: Vec<&str> = path.trim_matches('/').split('/').filter(|s| !s.is_empty()).collect();
    // TODO: match (method, segs.as_slice())
    todo!()
}
```

## Hints

- Matching on a slice pattern like ["nodes", id] is the clean core of the whole thing.
- Distinguish shape-matched-but-bad-id (400) from no shape at all (404).
- Handlers as plain fns returning (u16, String) keep the framework-shaped idea testable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


