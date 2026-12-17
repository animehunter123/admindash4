
# 097 — Every Change Hits the Disk

## Concept

Write-through persistence serializes the whole store to its JSON file after each successful mutation, inside the handler while state is locked.

## Task

Add save_store(path, &Store) and call it from create/delete handlers after mutating, returning AppError (not a half-saved success) when the write fails; test that a restart-shaped reload sees the change.

## Starter

```rust
fn save_store(path: &Path, store: &Store) -> Result<(), AppError> { todo!() }
async fn create(State(s): State<AppState>, Json(n): Json<NewNode>) -> Result<..., AppError> { todo!() }
```

## Hints

- Serialize with to_string_pretty so the file stays human-diffable.
- Order matters: mutate in memory, then save, then respond.
- Reloading from the same path in the test is the honest persistence proof.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


