
# 046 — One Enum, Many Costumes

## Concept

An enum implementing IntoResponse by delegating to each variant is the standard way to return different response kinds from one handler.

## Task

Define enum PageOrJson { Page(Html<String>), Data(Json<Node>) } with a hand-written IntoResponse, and a handler that picks the variant from a ?format= query parameter.

## Starter

```rust
enum PageOrJson { Page(Html<String>), Data(Json<Node>) }
// TODO: impl IntoResponse by matching and delegating
```

## Hints

- Inside into_response, call the variant's own into_response().
- The return type of into_response is axum::response::Response.
- Test format=html and format=json and check the content-type header differs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


