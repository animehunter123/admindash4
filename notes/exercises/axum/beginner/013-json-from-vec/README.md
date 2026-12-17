
# 013 — A Whole Fleet of JSON

## Concept

Json<Vec<T>> serializes a collection into a JSON array in one response.

## Task

Serve GET /api/menu returning a JSON array of at least three Dish structs (name and price) for a restaurant run by extremely organized raccoons. The whole menu must come from one handler returning one Json value.

## Starter

```rust
#[derive(serde::Serialize)]
struct Dish { name: String, price: u32 }

async fn menu() -> axum::Json<Vec<Dish>> {
    // TODO: build the vec, wrap it in Json
}
```

## Hints

- Construct the Vec inside the handler; there is no database yet and that is fine.
- u32 prices serialize as plain JSON numbers, no quotes.
- String fields need owned values — build them with .to_string() or String::from.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


