
# 085 — Name Taken, Sorry

## Concept

Checking membership in shared state before inserting turns a plain create endpoint into one that can answer 409 Conflict.

## Task

Build a tiny registry: POST /register with Json {"name": "..."} adds the name to a shared Vec if absent (201 "registered") or returns 409 with Json {"error": "name taken"} if present. The check and the insert must happen under the same write lock — checking, dropping the lock, then inserting lets two identical names race in, and your comment should say so.

## Starter

```rust
type Registry = std::sync::Arc<std::sync::RwLock<Vec<String>>>;
#[derive(serde::Deserialize)]
struct Register { name: String }
// TODO: one write lock covering contains + push
```

## Hints

- Hold one write guard across both operations; two separate lock acquisitions is the bug this exercise exists to prevent.
- StatusCode::CONFLICT is 409 — the precise code for 'your data fights existing data'.
- Case sensitivity: decide whether "Ana" and "ana" collide, and write the decision down.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


