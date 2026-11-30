# Exercise 107 — htmx toasts: tell them it worked

**Track A · 107**

## Goal

After a successful action the page should say so. A toast is an out-of-band div that appears, then clears itself on the next action.

## Your task

- POST `/add` returns the new item plus an out-of-band `<div id="toast" hx-swap-oob="true">Added!</div>`.
- The toast sits in a fixed corner of the page (inline style is fine).

## Run it

```bash
cargo run
```

## Check you got it right

`curl -X POST -d 'text=hello' http://127.0.0.1:3058/add` returns the item and a toast div.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
