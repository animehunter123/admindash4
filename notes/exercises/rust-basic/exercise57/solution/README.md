# Exercise 57 — Traits: shared behaviour (solution)

**Track A · 57**

## How it works

A `trait` declares method signatures with no body; `impl Trait for Type` fills them in. The caller only needs the trait in scope to call its methods. `Display` is the trait behind `{}` in `println!` — implement it and your type prints nicely. Traits are how Rust does polymorphism without inheritance: behaviour is attached to types, and generic code can demand `T: Describable` as a bound.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
