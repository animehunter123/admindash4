# Exercise 15 — Errors: saying no nicely

**Track A · 15**

## Goal

Not-found is not a crash. Return a proper 404 with a message
a human can act on.

## Your task

1. `GET /notes/{id}` returns the note for a known id, and 404 + `no note with id ...` for an unknown one.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3007/notes/welcome` → 200; `curl -i http://127.0.0.1:3007/notes/nope` → 404 with the message.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
