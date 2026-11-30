# Exercise 66 — File I/O: write it, read it back (solution)

**Track A · 66**

## How it works

`fs::write(path, contents)` creates or truncates a file in one call; `fs::read_to_string` reads a whole small file into a `String`. For larger files, `BufReader` wraps the file and `.lines()` yields one `io::Result<String>` per line, so memory stays flat. Both return `Result`, so `?` (or `expect`) handles the missing-file case. Paths are relative to the current working directory — `cargo run` runs in the exercise folder.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
