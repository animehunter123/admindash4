
# Axum 015 - Merge & Splitting Routers Across Functions

> Track: Axum · Exercise 15 of 25 · Hints only - no solutions.

## Concept

merge combines routers at the same level; functions returning Router per feature (board_routes(), widget_routes()) keep main.rs tiny and files focused - admindash4's module layout.

## Task

Write fn board_routes() -> Router and fn widget_routes() -> Router, each with two routes, and a main router merging both plus a home route. Put each function in its own mod in the same file to simulate separate files.

## Starter snippet

```rust
// TODO: mod board, mod widgets, merged router
```

## Hints

- merge panics on duplicate (method, path) pairs - a feature, it catches collisions early.
- Keep one shared state type for now when merging feature routers.

## Check yourself

All five routes respond; code is organized per feature.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


