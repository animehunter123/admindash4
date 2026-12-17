
# 034 — Address and Contents

## Concept

Extractors compose in one handler signature: infallible ones like Path first, the single body-consuming Json extractor last.

## Task

Build PUT-style POST /api/shelves/{id}/stock taking a Path<u32> shelf id and a Json body {"boxes": 4}, replying "Shelf 7 now reports 4 boxes." Try swapping the parameter order in a scratch copy and read the compile/runtime behavior — order is a rule, not a suggestion.

## Starter

```rust
async fn stock(
    axum::extract::Path(id): axum::extract::Path<u32>,
    axum::Json(body): axum::Json<StockBody>,
) -> String { todo!() }
#[derive(serde::Deserialize)]
struct StockBody { boxes: u32 }
```

## Hints

- Axum runs extractors left to right; the body can only be consumed once, so Json goes last.
- Two body extractors (Json plus Form) in one handler can never work.
- The reply needs both values — if one is unused, your format! is missing something.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


