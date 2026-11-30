# Exercise 130 — fetch II: query parameters (solution)

**Track B · 130**

## How it works

`new URLSearchParams({ q: "rust" }).toString()` produces `q=rust`, properly encoded — spaces become `+`, `&` becomes `%26`, things hand-concatenation gets wrong. The exercise's API does not filter server-side, so the page filters after fetching: that is the honest split — the query string is the request, the filter is where the data lives. (The htmx search in exercise 111 filters server-side; both are valid.)

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
