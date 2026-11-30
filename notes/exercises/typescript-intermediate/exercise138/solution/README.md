# Exercise 138 — CRUD client: delete with a confirm (solution)

**Track B · 138**

## How it works

`confirm()` is the browser's built-in yes/no dialog — it blocks until the user answers, returning `true` or `false`. The DELETE goes out only on `true`. Re-loading the list afterwards shows the server's truth, not an optimistic guess. A custom confirm modal (exercise 144) is nicer, but `confirm()` is the honest starting point — and the habit to keep is: destructive actions always ask first.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
