
# 051 — Find the Needle, Keep the Haystack

## Concept

A substring search is a filter over item text, typically driven by a required or optional query parameter.

## Task

Add GET /todos/search?q=... returning Json of todos whose text contains q, case-insensitively ("Milk" must find "buy milk"). An absent q returns the full list; an empty result returns an empty JSON array, not a 404 — finding nothing is a successful search.

## Starter

```rust
async fn search(
    axum::extract::State(t): axum::extract::State<Todos>,
    axum::extract::Query(q): axum::extract::Query<SearchParams>,
) -> axum::Json<Vec<Todo>> { todo!() }
#[derive(serde::Deserialize)] struct SearchParams { q: Option<String> }
```

## Hints

- to_lowercase() on both haystack and needle makes the comparison fair.
- str::contains is the whole matching engine at this scale.
- Empty Vec serializes to [] — test it and enjoy the anticlimax.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


