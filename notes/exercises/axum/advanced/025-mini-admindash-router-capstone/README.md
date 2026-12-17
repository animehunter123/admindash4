
# Axum 025 - Capstone: Mini admindash Router

> Track: Axum · Exercise 25 of 25 · Hints only - no solutions.

## Concept

Assemble the track: a router with shared JSON-store-shaped state, nested /panels routes, a Form save that redirects, a Json API with AppError, a login guard on admin routes, and oneshot tests.

## Task

Build app() with: GET / (html string), GET /panels/board (list from state), POST /panels/board (Form, push, Redirect), GET /api/nodes/{id} (Json or AppError::NotFound), nested /admin guarded by RequireLogin, merged feature routers, and at least 5 oneshot tests covering happy + error paths.

## Starter snippet

```rust
// Assemble from your previous exercises - no new concepts.
// TODO: app() + routes + tests
```

## Hints

- Reuse, do not rewrite: copy your AppError, guard, and store from earlier exercises.
- Test list first: write the 5 test names as comments, then fill them in.

## Check yourself

cargo test green with >=5 tests; every earlier concept appears exactly once in final form.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


