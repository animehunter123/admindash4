# Exercise 106 — htmx tabs: one panel at a time (solution)

**Track A · 106**

## How it works

Each tab is a button that fetches its panel into `#panel`. The active state is the hard part: the fragment alone cannot restyle the tab that was clicked, so the response also carries the tab row as an out-of-band swap (exercise 98) with the new active class. The server owns the state — the URL of the tab being shown — so a refresh of the full page can render the same tab active from the start.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
