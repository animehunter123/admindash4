# Exercise 114 — Mini dashboard 6: board + count + toast

**Track A · 114**

## Goal

The last htmx exercise puts it together: a board whose adds update the list, the count, and a toast in one response — the whole dashboard pattern in one file.

## Your task

- The board add form posts to `/add` and returns the new `<li>` + an out-of-band count + an out-of-band toast (exercises 98 + 107).
- The page also has the polling clock widget from exercise 113.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -X POST -d 'text=hello' http://127.0.0.1:3065/add` returns the item, a count, and a toast; `/` has nav, board, search box, and widgets.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
