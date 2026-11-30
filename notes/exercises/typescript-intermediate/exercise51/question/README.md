# Exercise 51 — Final project 3: search and delete

**Track B · 51**

## Goal

The final project: a mini dashboard page that talks to a
JSON API — nav, search, board, add, delete. Each of exercises
49–52 adds one piece; this README is for this exercise's piece
only, but the files are the same across all four.

## Your task

- Filter the rendered notes by the search box as you type (exercise 39's pattern, over title + body).
- Add a Delete button per card with a confirm, posting to `/api/notes/<id>/delete`, then re-render.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` and check this exercise's piece works (see the task list).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
