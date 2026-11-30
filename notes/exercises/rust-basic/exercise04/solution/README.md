# Exercise 04 — Structs and enums (solution)

**Track A · 04**

## How it works

`struct` = a record with named, typed fields. `enum` = a value
that is exactly one variant — the compiler forces `match` to
handle every variant, so adding a new role can never silently
fall through. `impl` adds methods; `&self` borrows the value
the method is called on. This is the exact shape of admindash4's
model: `AppEntry { id, name, route, visibility, order }` in
`backend/src/model.rs`, `Role { User, Editor, Admin }` in
`backend/src/auth.rs`.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
