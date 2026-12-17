
# 055 — Bouncer for Bad Input

## Concept

Manual validation in a handler turns domain rules (length, range) into 400 responses before any state changes.

## Task

Build POST /api/usernames accepting Json {"name": "..."} and validating: 3–12 characters, letters and digits only. Valid names get 201 "welcome, <name>"; invalid ones get 400 with a message naming the broken rule. Check every rule and report the first failure — a form letter of rejection, but a specific one.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Username { name: String }

async fn register(axum::Json(u): axum::Json<Username>) -> impl axum::response::IntoResponse { todo!() }
```

## Hints

- chars().count() measures length in characters; .len() measures bytes — know which your rule means.
- chars().all(|c| c.is_alphanumeric()) answers the second rule in one line.
- Early returns keep validation readable: fail fast, succeed last.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


