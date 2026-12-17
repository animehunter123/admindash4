
# Axum 002 - Multiple Methods & Route Chaining

> Track: Axum · Exercise 2 of 25 · Hints only - no solutions.

## Concept

One path can serve several methods: .route("/board", get(list).post(create)). Distinct paths for distinct resources keep handlers small - one handler per job, like admindash4's panels.

## Task

Build routes: GET/POST on /board, GET/DELETE on /board/item (placeholder handlers returning distinct strings). Note in a comment what a wrong-method request returns by default.

## Starter snippet

```rust
// TODO: four handlers + chained routes
```

## Hints

- Chain methods on one route call instead of registering the path twice.
- Axum returns 405 for a known path with a wrong method.

## Check yourself

Each method returns its own marker string.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


