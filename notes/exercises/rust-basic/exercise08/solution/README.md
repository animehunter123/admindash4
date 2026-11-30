# Exercise 08 — Mini project: a word counter CLI (solution)

**Track A · 08**

## How it works

`env::args()` yields the command line, `args[0]` being the
program itself. `args.get(1)` returns an `Option` — no crash
on a missing argument. `fs::read_to_string` returns a
`Result`; the `match` turns the error into a message on
stderr (`eprintln!`) plus a non-zero exit code.
`split_whitespace().count()` and `.lines().count()` are the
iterator pipelines from exercise 06 doing real work. This is
the shape of every small Rust CLI — including the
`admindash4 check` subcommand in `backend/src/main.rs`.

## Run it

```bash
cargo run -- Cargo.toml
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
