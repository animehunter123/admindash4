# Exercise 10 — Routing: many pages, one server (solution)

**Track A · 10**

## How it works

Routes are just a list: path + method + handler. Axum matches
the request path against the list in order and runs the first
match; nothing matches and Axum answers 404 itself. admindash4
keeps the same pattern at scale: `main.rs` holds the page
routes, and each app module (`admin.rs`, `copypasta.rs`, …)
exports its own `router()` that `main.rs` merges in — so no
single file ever holds all ~100 routes.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
