# Exercise 136 — CRUD client: create with POST

**Track B · 136**

## Goal

Creating is a POST and a re-render: send the new note, then fetch the list again so the page shows what the server actually stored.

## Your task

- A form posts `{title, body}` to `/api/notes` with `Content-Type: application/json`.
- On success, clear the form, show `"added!"`, and re-fetch the list.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — adding a note shows it in the list; reload keeps it (until the server restarts).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
