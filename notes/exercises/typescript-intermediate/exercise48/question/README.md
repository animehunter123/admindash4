# Exercise 48 — The other side: a tiny JSON API in Python

**Track B · 48**

## Goal

You have been calling APIs for eight exercises. Now read one:
a 60-line Python server with the same notes API as the Rust one
in exercise A16.

## Your task

- Run `server.py`; list the notes, add one, delete one — all with curl.
- Find each route in `server.py` and note where the data lives.

## Run it

```bash
python3 server.py
```

## Check you got it right

`curl http://127.0.0.1:8000/api/notes` lists the seed note; POST adds one; POST `.../0/delete` removes it. Restart the server — the notes reset (memory only).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
