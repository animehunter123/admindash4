
# 099 — Mini-Project: The Bookmark Vault API

## Concept

A complete JSON CRUD API combines State, Json, Path, AppError and oneshot tests in one small, honest service.

## Task

Build a bookmark API over Arc<RwLock<Vec<Bookmark>>>: POST creates with validation (201), GET lists with optional ?q= filter, GET /{id} or 404, PATCH updates title/tags, DELETE removes (204), all errors in one envelope, with at least six oneshot tests.

## Starter

```rust
#[derive(Serialize, Deserialize, Clone)]
struct Bookmark { id: u64, title: String, url: String, tags: Vec<String> }
// TODO: routes + handlers + tests
```

## Hints

- Plan the route table on paper first: method, path, status codes.
- PATCH wants a Partial-style input struct with Option fields.
- Reuse your AppError envelope and test helpers from earlier exercises.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


