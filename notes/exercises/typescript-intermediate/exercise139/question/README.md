# Exercise 139 — Loading skeletons and empty states

**Track B · 139**

## Goal

A list has three states, not one: loading, empty, and full. Each needs its own render — a blank page is not a loading state.

## Your task

- Show skeleton rows (`Loading…` placeholders) while fetching.
- If the list comes back empty, show `"No notes yet — add one!"`; on error, show the error.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — skeleton rows flash, then the notes appear; delete all notes and the empty message shows.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
