# Exercise 71 — Request headers: who is asking?

**Track A · 71**

## Goal

Headers ride along with every request. Reading one is an extractor, just like `Path` and `Query`.

## Your task

- Read the `user-agent` header with `HeaderMap` and echo it back.
- If the header is missing, answer `"no user-agent"` instead of panicking.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -A 'my-browser/1.0' http://127.0.0.1:3022/` prints `you are: my-browser/1.0`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
