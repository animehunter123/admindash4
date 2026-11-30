# Exercise 133 — Search, filter, and sort — together (solution)

**Track B · 133**

## How it works

The pattern is: fetch once into `allNotes`, keep the controls' values as state, and derive `view = allNotes.filter(search).filter(kind).sort(order)` in a single `apply()` that every control calls. There is exactly one render path, so the three controls can never disagree. Sorting a copy (`[...view].sort(...)`) keeps the fetched order intact for the next derivation.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
