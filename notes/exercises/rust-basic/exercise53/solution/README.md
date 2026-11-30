# Exercise 53 — Strings: String vs &str (solution)

**Track A · 53**

## How it works

`String` owns its bytes on the heap, so it can grow with `push_str` and `push`. `&str` is a borrowed view into somebody else's bytes — cheap to pass around, but it cannot grow and it cannot outlive its owner. `format!` builds a new `String` from pieces. Slicing `&s[..5]` borrows the first 5 bytes; it must land on a character boundary, or it panics.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
