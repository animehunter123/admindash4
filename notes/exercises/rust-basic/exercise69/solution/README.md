# Exercise 69 — Mini project: a todo list CLI (solution)

**Track A · 69**

## How it works

A subcommand CLI is a `match` on `args[0]`: each arm is one command. The file is the database — read it with `fs::read_to_string` (treat a missing file as empty), write it back with `fs::write`. `Vec::remove(n)` deletes by index; checking the bounds first turns an out-of-range number into a friendly error instead of a panic. This is the same shape as admindash4's single JSON store, shrunk to one file.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
