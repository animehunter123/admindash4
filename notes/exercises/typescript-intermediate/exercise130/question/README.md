# Exercise 130 — fetch II: query parameters

**Track B · 130**

## Goal

Search terms travel in the URL. `URLSearchParams` builds the query string for you — no hand-rolled `?q=` + value.

## Your task

- Build the URL `/api/notes?q=rust` with `URLSearchParams` and fetch it — wait, the API ignores `q`! So: fetch all notes, then filter client-side by the query you sent.
- Show the search box value and the filtered results.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — typing `rust` and clicking Search shows only the Rust note.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
