# Exercise 143 — Tabs II: the URL remembers the tab

**Track B · 143**

## Goal

A tab that lives in the URL can be bookmarked and shared. The hash is the state; the `hashchange` event is the update.

## Your task

- Three tabs; clicking one sets `location.hash` to `#board` / `#widgets` / `#settings`.
- On load and on `hashchange`, show the tab named by the hash (default `#board`).

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/#widgets` — the widgets tab is showing; click Board and the URL becomes `#board`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
