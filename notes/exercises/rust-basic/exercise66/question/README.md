# Exercise 66 — File I/O: write it, read it back

**Track A · 66**

## Goal

Files are just bytes with a path. `fs::write`/`read_to_string` cover the one-shot cases; `BufReader` streams big files line by line.

## Your task

- Write three lines (`board`, `widgets`, `kanban`) to `panels.txt` in the exercise folder.
- Read the file back with `BufReader` and print each line numbered.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `1. board`, `2. widgets`, `3. kanban` (and creates `panels.txt`).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
