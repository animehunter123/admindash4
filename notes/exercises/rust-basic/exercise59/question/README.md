# Exercise 59 — Error handling with `?`

**Track A · 59**

## Goal

`?` is the quiet workhorse of Rust error handling: on `Err` it returns early, on `Ok` it unwraps.

## Your task

- Write `fn read_first_line(path: &str) -> Result<String, std::io::Error>` that reads a file and returns its first line.
- Call it from `main` (which returns `Result<(), std::io::Error>`) on `Cargo.toml` and print the line.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints the first line of `Cargo.toml` (`[package]`).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
