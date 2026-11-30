# Exercise 05 — Result and Option

**Track A · 05**

## Goal

Rust has no exceptions and no null. Fallible things return
`Result`, maybe-there things return `Option`.

## Your task

- Write `port_from_env` returning `Result<u16, String>`.
- Handle both outcomes with `match`; find the first even number with `Option`.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `9999 -> port 9999`, an error line for `banana`, and `first even: 4`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
