# Exercise 58 — Generics: one function, many types (solution)

**Track A · 58**

## How it works

`<T>` declares a type parameter — a placeholder the caller fills in. `T: PartialOrd` is a bound: only types that can be compared with `>` may be used, which is what lets the body call `a > b`. The compiler monomorphises: it generates a separate copy of the function for each concrete type used, so generics cost nothing at runtime. `&str` implements `PartialOrd` lexicographically, so the same function compares words.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
