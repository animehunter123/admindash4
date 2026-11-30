# Exercise 123 — Events II: delegation

**Track B · 123**

## Goal

One listener on the parent beats ten listeners on the children — and it keeps working for items added later.

## Your task

- Put ONE click listener on the `<ul>`; when a button inside a row is clicked, remove that row.
- Add new rows with the form — the same listener must delete them too (no new listeners).

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — clicking any row's ✕ removes it, including rows you just added.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
