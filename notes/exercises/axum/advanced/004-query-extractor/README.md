
# Axum 004 - Query Extractor

> Track: Axum · Exercise 4 of 25 · Hints only - no solutions.

## Concept

Query<T> deserializes the query string into a struct (via serde). Option fields make parameters optional; #[serde(default)] supplies defaults - the pattern behind admindash4's ?q= search and ?tree=admin.

## Task

Define struct BoardParams { q: Option<String>, page with a default } , add GET /board taking Query<BoardParams> and echoing both values.

## Starter snippet

```rust
use axum::extract::Query;
use serde::Deserialize;
#[derive(Deserialize, Debug)]
struct BoardParams { /* TODO */ }
// TODO: handler + route
```

## Hints

- Query structs derive Deserialize, not Serialize.
- Missing non-Option field without default = 400 rejection.

## Check yourself

"/board", "/board?q=rust", "/board?q=rust&page=2" all respond sensibly.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


