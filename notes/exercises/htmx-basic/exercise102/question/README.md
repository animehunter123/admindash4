# Exercise 102 — htmx validation: check as you type

**Track A · 102**

## Goal

Validation belongs on the server: the input asks on every change, and the server answers with either silence or the error.

## Your task

- An input `name="username"` posts to `/check` on `change` (`hx-trigger="change"`, `hx-target="#username-error"`).
- The server answers `""` when the name is 3+ letters, otherwise `"name must be at least 3 letters"`.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -X POST -d 'username=ab' http://127.0.0.1:3053/check` prints the error; `username=Lock` prints nothing.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
