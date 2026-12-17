
# 012 — JSON, Fresh Off the Struct

## Concept

axum::Json plus a serde::Serialize struct turns a Rust value into a JSON response with an application/json content type.

## Task

Define a Ship struct (name, crew, cargo) deriving Serialize, and serve one hard-coded ship as JSON at GET /api/ship. Curl it and admire your struct wearing JSON clothes. Add serde with the derive feature to Cargo.toml.

## Starter

```rust
use axum::Json;
use serde::Serialize;

#[derive(Serialize)]
struct Ship {
    // TODO: name, crew, cargo fields
}

// TODO: handler returning Json<Ship>
```

## Hints

- Json(value) wraps your struct; the handler's return type is Json<Ship>.
- Field names become JSON keys exactly as written in Rust (snake_case).
- If serialization could fail you would care; for plain data structs it simply works.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


