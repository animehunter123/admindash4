# Exercise 131 — fetch error handling: when the API says no

**Track B · 131**

## Goal

`fetch` only throws on network failure — a 500 is a successful fetch of an error. You must check `res.ok` yourself.

## Your task

- Fetch `/api/boom` (always 500) and `/api/notes` (works). Show `"error: 500"` for the first and the notes for the second.
- Wrap both in try/catch so a dead server shows `"could not reach the server"`.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — the boom box shows `error: 500` and the notes box shows the notes.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
