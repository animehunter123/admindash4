# Exercise 140 — localStorage cache: fast, then fresh (solution)

**Track B · 140**

## How it works

The cache is a JSON string with a timestamp: `localStorage` holds the last good answer, so the first paint needs no network at all. The fetch still runs — the cached render is stale by definition — and when it returns, the page re-renders and the cache is rewritten. That is stale-while-revalidate in miniature: speed from the cache, correctness from the network, and the label tells the user which one they are looking at.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
