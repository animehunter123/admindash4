
# 061 — Guard the Room, Not the Building

## Concept

route_layer applies middleware only to routes already registered on that router, while layer also wraps fallbacks and future routes — order changes meaning.

## Task

Build a router where a login check guards two existing admin routes via route_layer, then add a third route after the route_layer call and test whether it is guarded — writing a comment on what you observed.

## Starter

```rust
let app = Router::new()
    .route("/a", get(a)).route("/b", get(b))
    // TODO: .route_layer(login_layer) then .route("/c", get(c))
```

## Hints

- route_layer's docs warn it only covers routes registered before it.
- Your /c experiment is the real lesson — run it, don't guess.
- layer() after all routes is the blunt alternative; note the trade-off.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


