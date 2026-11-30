# Exercise 108 — htmx sorting: click a header (solution)

**Track A · 108**

## How it works

The header carries the sort key as a query parameter, and the fragment route sorts before rendering — the template never sorts. `sort_by_key` with a closure that picks the field (exercise 61) does the work; the handler just chooses which closure to use. Returning the whole table as the fragment keeps the header and the rows in sync: the sorted column's header can carry its own active mark.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
