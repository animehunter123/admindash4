# Exercise 69 — Mini project: a todo list CLI

**Track A · 69**

## Goal

Everything so far, in one small program: arguments pick the command, a file holds the data, `Result` carries the errors.

## Your task

- `todo add <text>` appends a line to `todos.txt`; `todo list` prints numbered todos; `todo done <n>` removes line n.
- Keep the file format one todo per line. Print usage for unknown commands.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run -- add "buy milk"` then `cargo run -- list` prints `1. buy milk`; `cargo run -- done 1` removes it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
