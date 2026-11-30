# Exercise 135 — Pagination, client-side (solution)

**Track B · 135**

## How it works

`slice(start, end)` returns a shallow copy of that window — the original array is never touched, so paging is pure derivation like exercise 133's filter. The page number is clamped to `1..pages`, and the buttons' `disabled` state is derived from it, so the UI can never ask for page 0 or page 4. Same arithmetic as the server pagination in exercise 76 — the formula does not care where it runs.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
