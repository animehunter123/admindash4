# Exercise 149 — Small client app 1: the notes app (solution)

**Track B · 149**

## How it works

This is exercises 130 (fetch), 133 (search + sort), 136 (add), and 138 (delete) in one file. The structure is the lesson: `allNotes` is the data, `render()` derives the view from the search/sort state, and every action ends by re-fetching or re-rendering. Nothing here is new — a client app is the earlier exercises, combined, with the state kept in one place.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
