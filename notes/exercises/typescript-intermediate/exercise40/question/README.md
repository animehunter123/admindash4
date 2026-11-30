# Exercise 40 — fetch: load JSON from an API

**Track B · 40**

## Goal

Your page talks to a server for the first time: `fetch` the
notes, render them. The server is a 60-line Python file.

## Your task

- `fetch("/api/notes")`, parse the JSON, render each note as a card.
- Show a readable error if the request fails.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — the Welcome note appears, loaded from the API (check the Network tab: one GET to `/api/notes`).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
