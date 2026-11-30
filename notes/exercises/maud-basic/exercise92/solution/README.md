# Exercise 92 — Maud partials: one renderer, two routes (solution)

**Track A · 92**

## How it works

A fragment function returns `Markup` with no `<html>` around it. The page handler calls it inside the layout; the fragment route returns it directly, and Axum sets the content type from the `Markup` return type either way. Because both routes call the same function, the list can never drift between the page and the fragment — there is exactly one place that knows how a note looks.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
