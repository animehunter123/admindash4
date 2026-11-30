# Exercise 127 — Sorting a list on the page (solution)

**Track B · 127**

## How it works

`Array.sort()` sorts in place, which is why the exercise sorts a copy: `[...names]` spreads the array into a fresh one, so the original order survives for Reset. The comparator `(a, b) => a.localeCompare(b)` returns negative/zero/positive, and `localeCompare` handles alphabetical order properly (case, accents). After sorting, the render function draws the list from scratch — same render, new order.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
