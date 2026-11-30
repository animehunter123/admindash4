# Exercise 02 — Variables and types (solution)

**Track A · 02**

## How it works

Rust infers types: `9999` becomes `i32`, `true` becomes `bool`.
You only write the type when the compiler cannot infer it, or when
you want to be explicit (`let timeout_secs: u64 = 15`). Variables
are immutable by default — `let mut` opts into mutation.
Shadowing (`let port = 8080;`) creates a *new* variable that hides
the old one; it is the idiomatic way to transform a value without
`mut`. admindash4 uses shadowing everywhere a value is parsed and
then re-parsed.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
