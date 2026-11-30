# Exercise 82 — JSON CRUD: the full set

**Track A · 82**

## Goal

CRUD is four verbs on one resource: create, read, update, delete. The in-memory store from exercise 16, finished.

## Your task

- Keep notes in `Arc<Mutex<Vec<Note>>>`; add PUT `/notes/{id}` to replace a note and DELETE `/notes/{id}` to remove one.
- Both answer 404 when the id does not exist.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -X PUT -H 'Content-Type: application/json' -d '{"title":"B","body":"2"}' http://127.0.0.1:3033/notes/0` then GET shows the new title; DELETE removes it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
