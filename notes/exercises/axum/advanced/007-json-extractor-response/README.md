
# Axum 007 - Json Extractor & Json Responses

> Track: Axum · Exercise 7 of 25 · Hints only - no solutions.

## Concept

Json<T> parses a JSON request body (Deserialize) and, returned from a handler, serializes a Serialize struct with a JSON content type. Two directions, one type.

## Task

Build POST /api/nodes taking Json<NewNode> and returning (StatusCode::CREATED, Json<Node>) with a made-up id. Define both structs with serde derives.

## Starter snippet

```rust
use axum::{Json, http::StatusCode};
use serde::{Deserialize, Serialize};
#[derive(Deserialize)] struct NewNode { title: String }
#[derive(Serialize)] struct Node { id: u64, title: String }
// TODO: handler + route
```

## Hints

- Returning a tuple (StatusCode, Json<T>) sets status and body together.
- Invalid JSON body = automatic rejection; try it.

## Check yourself

Valid JSON creates; malformed JSON is rejected cleanly.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


