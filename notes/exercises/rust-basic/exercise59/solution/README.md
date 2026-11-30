# Exercise 59 — Error handling with `?` (solution)

**Track A · 59**

## How it works

`?` after a `Result` means: if this is `Err(e)`, return `Err(e)` from the current function immediately; if it is `Ok(v)`, give me `v`. That is why the function's error type must match (or convert with `From`). `main` may return a `Result`, and Rust prints a `Debug` error and exits non-zero if it is `Err`. `.lines().next()` gives `Option<Result<String>>`, hence the double unwrap pattern in the solution.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
