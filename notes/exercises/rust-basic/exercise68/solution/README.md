# Exercise 68 — Testing II: tables and messages (solution)

**Track A · 68**

## How it works

A test is a function marked `#[test]`; it passes if it returns without panicking. `assert_eq!(a, b)` panics with both values when they differ — the message tells you exactly what went wrong. Table-driven tests loop over `(input, expected)` pairs, so adding a case is one line, not one function; include the input in the assert message so a failure names the culprit. Tests live in `#[cfg(test)] mod tests`, compiled only for `cargo test`, never shipped in the binary.

## Run it

```bash
cargo test
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
