
# 023 — Path With a Name Tag

## Concept

Path<T> where T is a Deserialize struct maps named segments to named fields instead of anonymous tuple positions.

## Task

Define a struct ShelfPath { library: String, shelf: u32 } deriving Deserialize, and build GET /libs/{library}/shelves/{shelf} returning a sentence using both fields by name. Same power as the tuple, but the code reads like the URL.

## Starter

```rust
use axum::extract::Path;
use serde::Deserialize;

#[derive(Deserialize)]
struct ShelfPath { library: String, shelf: u32 }

async fn shelf(Path(p): Path<ShelfPath>) -> String { todo!() }
```

## Hints

- Field names must match the {names} in the route pattern exactly.
- A bad shelf number rejects automatically, same as the typed tuple.
- This is the same serde Deserialize machinery you will reuse for Query and Form.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


