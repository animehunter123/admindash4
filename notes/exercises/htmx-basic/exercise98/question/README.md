# Exercise 98 — htmx out-of-band swaps

**Track A · 98**

## Goal

One response can update more than its target: an out-of-band element in the response swaps into a different part of the page.

## Your task

- POST `/add` adds a post and returns the new list item AND an out-of-band `<span id="count">` with the new total.
- The page's counter (outside the list) must update without a reload.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -X POST -d 'text=hello' http://127.0.0.1:3049/add` returns the item plus `<span id="count" hx-swap-oob="true">`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
