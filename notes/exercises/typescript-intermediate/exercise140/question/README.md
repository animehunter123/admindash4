# Exercise 140 — localStorage cache: fast, then fresh

**Track B · 140**

## Goal

Show the cached answer instantly, then fetch the fresh one in the background. Fast first paint, correct second paint.

## Your task

- On load, render the notes cached in localStorage under `"ex140-notes"` immediately (with a `"cached"` label).
- Then fetch fresh notes, re-render, and update the cache.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — the second visit shows the notes instantly with a `cached` label, then the label clears when fresh data arrives.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
