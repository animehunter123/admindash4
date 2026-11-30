# Exercise 134 — Debounced search input

**Track B · 134**

## Goal

Debounce means: wait until the user stops typing, then act. One timer, reset on every keystroke — the client-side twin of exercise 111.

## Your task

- A search box filters a local list, but only 300ms after the last keystroke.
- Show a `Searching…` line while waiting, and count how many searches actually ran (it should be far fewer than keystrokes).

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — typing fast runs one search at the end, not one per letter; the counter proves it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
