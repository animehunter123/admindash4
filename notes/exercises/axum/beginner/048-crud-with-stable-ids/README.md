
# 048 — IDs That Don't Move House

## Concept

Storing items as structs with an id field (plus a next-id counter in state) gives items stable identities across deletions.

## Task

Rebuild the to-do store properly: items are Todo { id: u64, text: String, done: bool } (Serialize + Deserialize pieces as needed) and state also holds a next_id counter. POST /todos assigns the id, GET /todos/{id} fetches by id rather than position. Delete a middle item (reuse your delete handler, adapted) and show the survivors keep their original ids.

## Starter

```rust
#[derive(Clone, serde::Serialize)]
struct Todo { id: u64, text: String, done: bool }
struct Store { items: Vec<Todo>, next_id: u64 }
type Todos = std::sync::Arc<std::sync::RwLock<Store>>;
```

## Hints

- Find by id with iter().find(|t| t.id == id) instead of indexing.
- Increment next_id at creation time, inside the same write lock as the push.
- done starts false; nothing in this exercise flips it — that is next.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


