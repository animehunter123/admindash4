
# 038 — One Param, Many Values

## Concept

Repeated query keys (?tag=a&tag=b) need special handling: serde_urlencoded collects them into a Vec only in supported extractor setups.

## Task

Build GET /filter that returns every tag value from ?tag=rust&tag=web as a JSON array; if plain Query<Vec<...>> fights you, accept the raw Query as a HashMap-based struct or parse from Uri and document which route you took in a comment.

## Starter

```rust
#[derive(Deserialize)]
struct TagParams { /* TODO: how will tags arrive? */ }
async fn filter(Query(p): Query<TagParams>) -> Json<Vec<String>> { todo!() }
```

## Hints

- Try a Vec<String> field first and read the actual rejection error carefully.
- serde_urlencoded's treatment of repeated keys is the crux — test, don't assume.
- A fallback is splitting a single comma-joined tag param; supporting both is a nice stretch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


