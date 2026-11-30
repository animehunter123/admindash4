# Exercise 137 — CRUD client: edit with PUT

**Track B · 137**

## Goal

Editing is a form filled with the current values, a PUT to the item's URL, and a re-render. The id travels in the URL, not the body.

## Your task

- Each note gets an Edit button; clicking it fills the form with that note's title/body and remembers its id.
- Submitting PUTs to `/api/notes/<id>` and re-loads the list.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — edit a note's title, save, and the list shows the new title.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
