# Exercise 39 — Search filter on a page

**Track B · 39**

## Goal

The client-side version of admindash4's home search: filter a
list as you type, with no server at all.

## Your task

- On every keystroke, show only the apps matching the query (case-insensitive).
- Empty query shows all; no match shows `no matches`.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Type `o` — only names with `o` remain; clear the box — all seven return.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
