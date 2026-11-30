# Exercise 67 — CLI arguments: parse or explain (solution)

**Track A · 67**

## How it works

`env::args()` yields the program name first, then the real arguments — `.skip(1)` drops the name. Arguments are always `String`s; `.parse::<i32>()` converts and returns a `Result`, so a non-number is a normal error, not a crash. `process::exit(2)` ends the program with that status code, the Unix convention for bad usage. `cargo run -- <args>` passes everything after `--` to your program, not to cargo.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
