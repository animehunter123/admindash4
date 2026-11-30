# Exercise 110 — htmx lazy load: fetch when seen

**Track A · 110**

## Goal

Not everything needs to load at once. A widget that fetches on `revealed` loads only when the user scrolls to it — the page paints fast and fills in.

## Your task

- The home page has three widget boxes; each loads its content with `hx-get="/widget/{name}" hx-trigger="revealed"`.
- Each widget route sleeps half a second, then returns its content.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3061/widget/clock` returns the clock content after ~0.5s; `/` returns instantly with three placeholders.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
