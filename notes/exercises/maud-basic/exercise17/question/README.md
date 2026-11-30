# Exercise 17 — Your first Maud template

**Track A · 17**

## Goal

Return HTML from a handler — not a string of tags, but a Maud
template that the compiler checks.

## Your task

- Make `home()` return a page with an `<h1>admindash4</h1>` and a welcome `<p>`.
- Curl it and check the HTML comes back.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3009/` returns HTML with `<h1>admindash4</h1>`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
