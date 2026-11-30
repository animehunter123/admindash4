# Exercise 07 — Modules and tests (solution)

**Track A · 07**

## How it works

`mod math { ... }` groups code; `pub` makes an item visible
outside its module. `#[cfg(test)]` means 'compile this module
only when testing', so tests never ship in the binary.
`assert_eq!` fails the test with a readable diff when the two
sides differ. `cargo test` runs every `#[test]` in the crate.
admindash4's `backend/src/schema.rs` and `store.rs` are full of
these in-file test modules — a migration step is never shipped
without a test that migrates a small old file and checks the
result.

## Run it

```bash
cargo test
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
