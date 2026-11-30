# Exercise 42 — Loading and error states

**Track B · 42**

## Goal

A page that never tells you what it is doing feels broken.
Add the three states every real page needs: loading, done, failed.

## Your task

- Show `loading…` while fetching; a useful error if the fetch fails.
- Show `saved ✓` for 2 seconds after a good POST, `save failed` after a bad one.

## Run it

```bash
python3 server.py
```

## Check you got it right

Load the page — notes appear. Stop server.py, reload — the error message names the problem. Restart it, add a note — `saved ✓` flashes.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
