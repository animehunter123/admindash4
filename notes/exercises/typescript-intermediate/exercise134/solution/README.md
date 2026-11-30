# Exercise 134 — Debounced search input (solution)

**Track B · 134**

## How it works

Debounce is a timer id plus `clearTimeout`: every `input` event cancels the pending timer and starts a fresh 300ms one, so the search only runs after a pause. The search itself is the same filter as exercise 39 — the new part is when it runs. Without debounce, a fast typist fires a search per letter; with it, one per thought.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
