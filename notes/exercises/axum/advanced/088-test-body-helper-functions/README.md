
# 088 — A Tidy Little Test Toolkit

## Concept

Small helpers (body_string, body_json, get, post_json) remove oneshot boilerplate so each test reads as intent, not plumbing.

## Task

Write a #[cfg(test)] helpers module with async fns to collect a response body as String and as serde_json::Value, plus a get(app, path) shortcut, then refactor two earlier tests to use them.

## Starter

```rust
#[cfg(test)]
mod helpers {
    // TODO: pub async fn body_string(res: Response) -> String
    // TODO: pub async fn body_json(res: Response) -> serde_json::Value
}
```

## Hints

- axum::body::to_bytes(body, usize::MAX) collects the body.
- Helpers taking Router by value and cloning inside keep call sites short.
- Refactoring passing tests without changing assertions proves the helpers faithful.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


