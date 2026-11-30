# Exercise 101 — htmx modal: load the dialog (solution)

**Track A · 101**

## How it works

The modal pattern is two fragments: `/modal` returns the dialog, `/empty` returns an empty body, and the close button `hx-get`s `/empty` into the same `#modal` target — swapping in nothing closes the dialog. No JavaScript state, no show/hide classes: the dialog exists exactly when the server says it does. admindash4's modals are richer (drag, resize, Escape), but this is the skeleton underneath.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
