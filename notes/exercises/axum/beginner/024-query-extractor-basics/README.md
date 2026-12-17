
# 024 — Questions After the Question Mark

## Concept

The Query<T> extractor parses the URL query string (?a=1&b=2) into a Deserialize struct.

## Task

Build GET /search with a Query struct holding a required q: String field, returning "You searched for: <q>". Visit /search?q=moon+cheese and also bare /search, and record in a comment what the missing-field request produces.

## Starter

```rust
use axum::extract::Query;
use serde::Deserialize;

#[derive(Deserialize)]
struct Search { q: String }

async fn search(Query(s): Query<Search>) -> String { todo!() }
```

## Hints

- Missing required fields make the extractor reject with 400 before your handler runs.
- Query params arrive URL-decoded; the + in the URL becomes a space for you.
- Query and Path are different extractors even though both fill structs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


