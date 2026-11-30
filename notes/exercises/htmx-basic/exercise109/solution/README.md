# Exercise 109 — htmx pagination: prev / next (solution)

**Track A · 109**

## How it works

The page number is the only state, and it lives in the URL — there is nothing to remember on the server, so a refresh or a shared link lands on the same page. The fragment includes its own navigation, so each response is self-contained: items plus the buttons that lead onwards. Hiding Prev on page 1 and Next on the last page is a server-side `@if`, not client logic.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
