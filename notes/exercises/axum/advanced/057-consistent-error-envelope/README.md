
# 057 — All Errors Wear the Same Uniform

## Concept

Wrapping every error response in one JSON envelope {error: {code, message}} gives API clients a single shape to parse.

## Task

Make AppError's IntoResponse always emit that envelope (code as a stable string like "not_found"), including for the Internal variant, and assert the envelope keys in tests for two variants.

## Starter

```rust
impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        // TODO: (status, Json(json!({"error": {...}})))
        todo!()
    }
}
```

## Hints

- serde_json::json! builds the envelope without a dedicated struct.
- Keep a code string per variant separate from the human message.
- The status still varies per variant even though the body shape does not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


