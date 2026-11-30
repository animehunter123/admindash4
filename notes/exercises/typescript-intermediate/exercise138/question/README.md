# Exercise 138 — CRUD client: delete with a confirm

**Track B · 138**

## Goal

Deleting is a DELETE and a re-render — with a confirm first, because there is no undo on this page (the real app has one; see the v0.0.30 notes).

## Your task

- Each note gets a Delete button; clicking it asks `confirm("Delete this note?")` first.
- On confirm, DELETE `/api/notes/<id>` and re-load the list.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — deleting a note removes it after the confirm; cancelling the confirm keeps it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
