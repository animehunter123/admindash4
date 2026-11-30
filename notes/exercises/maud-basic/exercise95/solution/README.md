# Exercise 95 — Maud error pages: 404 and 500 in the shell (solution)

**Track A · 95**

## How it works

An error page is a template like any other — the layout function does not care that the body is an error. The handler returns `(StatusCode, Markup)`, so the status and the rendered page travel together. One `error_page` function for every code keeps the wording consistent: the code, one plain sentence, and a link home. Never leak internals into the message — the user needs the next step, not a stack trace.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
