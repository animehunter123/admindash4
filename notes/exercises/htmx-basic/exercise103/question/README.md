# Exercise 103 — htmx indicators: show the spinner

**Track A · 103**

## Goal

A request takes time; an indicator shows it. htmx toggles the indicator's visibility for you — you only style it.

## Your task

- Add a `<div id="spinner" class="htmx-indicator">Loading…</div>` and point the button's `hx-indicator` at it.
- GET `/slow` sleeps 1 second, then returns the fragment.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3054/slow` takes ~1s and returns the fragment; the page has an `htmx-indicator` element.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
