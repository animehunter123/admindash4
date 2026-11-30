# Exercise 83 — Testing handlers without a server

**Track A · 83**

## Goal

A handler is a function — test it like one. No socket, no port, no waiting for a server to boot.

## Your task

- Write a `greet` handler returning `"hello, <name>"` for `Path<String>`.
- Add a `#[tokio::test]` that calls `greet(Path("Lock".into())).await` and asserts the text.

## Run it

```bash
cargo test
```

## Check you got it right

`cargo test` passes 1 test.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
