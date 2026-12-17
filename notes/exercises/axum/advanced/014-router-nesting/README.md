
# Axum 014 - Router Nesting with nest

> Track: Axum · Exercise 14 of 25 · Hints only - no solutions.

## Concept

nest("/admin", sub_router) mounts a router under a prefix - paths, state, and middleware compose. admindash4's /panels/* area is this idea.

## Task

Build an admin sub-router with GET / (dashboard) and GET /users, nest it at /admin, keep a public GET / at the root router, and verify full paths. Note what happens to a trailing slash.

## Starter snippet

```rust
// TODO: admin_router + Router::new().nest("/admin", admin_router)
```

## Hints

- Handlers inside the nested router write paths relative to the prefix.
- nest strips the prefix before the inner router matches.

## Check yourself

/admin and /admin/users work; inner handlers never mention /admin.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


