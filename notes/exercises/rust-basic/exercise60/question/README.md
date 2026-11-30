# Exercise 60 — A custom error type

**Track A · 60**

## Goal

Real programs name their failures. A small error enum with `Display` turns cryptic errors into sentences.

## Your task

- Define `enum AppError { NotFound(String), Empty }` and implement `Display` for it.
- Write `fn find(items: &[&str], want: &str) -> Result<&str, AppError>` and print both the success and the error case.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `found: board` and `error: no item named kanban`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
