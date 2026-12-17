
# 055 — Your Title Is Too Short, Politely in JSON

## Concept

Validation failures deserve 422 Unprocessable Content with a structured JSON body listing field problems, distinct from a 400 syntax error.

## Task

Build POST /nodes that checks title length and URL scheme manually, returning 422 with Json({"errors": [...]}) listing every problem found, or 201 with the created node when clean.

## Starter

```rust
async fn create(Json(n): Json<NewNode>) -> Result<(StatusCode, Json<Node>), AppError> { todo!() }
// TODO: collect all validation problems, not just the first
```

## Hints

- Collect problems into a Vec<String> and only bail if it is non-empty.
- AppError::Validation(Vec<String>) carrying the list keeps the shape reusable.
- A body with two problems must report both — write that test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


