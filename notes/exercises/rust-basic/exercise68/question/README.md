# Exercise 68 — Testing II: tables and messages

**Track A · 68**

## Goal

Good tests are tables: the same check run over many inputs. A failing test should say which input broke it.

## Your task

- Write `fn double(n: i32) -> i32` and a table-driven test over `[(0, 0), (21, 42), (-3, -6)]`.
- Add a test that asserts a `Result` is `Err` for a bad input using `assert!(...)`.

## Run it

```bash
cargo test
```

## Check you got it right

`cargo test` passes 2 tests.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
