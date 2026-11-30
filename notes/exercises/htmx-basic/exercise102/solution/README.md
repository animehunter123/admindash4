# Exercise 102 — htmx validation: check as you type (solution)

**Track A · 102**

## How it works

`hx-trigger="change"` fires when the input loses focus after a change (or on every change for selects) — the check runs without a submit. The response is a fragment, not a page: an empty body clears the error span, a message fills it. Because the rule lives server-side, the same check can be reused by the real submit handler — client-side checks are a courtesy, server-side checks are the gate.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
