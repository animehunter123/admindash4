
# 098 — Mini-Project: Kanban API (Cards)

## Concept

Capstone part one: a kanban API models cards with a column field; creating and listing cards is CRUD with a domain costume on.

## Task

Start a tiny kanban API: Card { id, title, column } where column is one of "todo", "doing", "done" (validate on create: anything else gets a 400 naming the legal columns). POST /cards creates (201), GET /cards lists all as Json, GET /cards?column=doing filters. State is the familiar Arc<RwLock<Store>> with next_id. The board is imaginary; the API is real.

## Starter

```rust
#[derive(Clone, serde::Serialize)]
struct Card { id: u64, title: String, column: String }
#[derive(serde::Deserialize)]
struct NewCard { title: String, column: String }
const COLUMNS: [&str; 3] = ["todo", "doing", "done"];
// TODO: create with validation, list, filter
```

## Hints

- COLUMNS.contains(&new.column.as_str()) is the entire validation department.
- The filter reuses exercise 50's optional-query pattern with a String instead of a bool.
- Return the created card as Json with the 201 so clients learn its id.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


