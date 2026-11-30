# Exercise 41 — fetch: post JSON to an API

**Track B · 41**

## Goal

Send data back: the form posts JSON, the list re-loads. This
is the create half of every API in the dashboard.

## Your task

- Load the notes on start (exercise 40).
- On submit, POST the new note as JSON to `/api/notes`, then re-render.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/`, add a note — it appears; reload the page — it is still there (the server kept it).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
