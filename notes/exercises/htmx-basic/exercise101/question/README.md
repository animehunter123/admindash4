# Exercise 101 — htmx modal: load the dialog

**Track A · 101**

## Goal

A modal is a div that gets filled on demand: click loads the dialog content, close empties it. The server renders the dialog, not JavaScript.

## Your task

- Add a button `hx-get="/modal" hx-target="#modal"` and an empty `<div id="modal">`.
- GET `/modal` returns the dialog HTML with a close button that clears `#modal` (hint: `hx-get="/empty"` or a button with `onclick` is cheating — use an `hx-get` to a route returning an empty string).

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3052/modal` returns dialog HTML with a close control; `/empty` returns nothing.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
