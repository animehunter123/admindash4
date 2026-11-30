# Exercise 75 — JSON validation: reject bad input

**Track A · 75**

## Goal

Never trust the body. Validate it in the handler and answer 422 with a message the client can show.

## Your task

- Accept JSON `{"title": ..., "body": ...}` at POST `/notes`.
- Reject an empty title with 422 and `{"error": "title is required"}`; accept the rest with 201.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -X POST -H 'Content-Type: application/json' -d '{"title":"","body":"x"}' http://127.0.0.1:3026/notes` returns 422; a real title returns 201.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
