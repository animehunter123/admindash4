# Exercise 12 — JSON in and out

**Track A · 12**

## Goal

The API shape: structs become JSON, JSON becomes structs.
This is how CopyPasta, RemoteShell and Kanban talk to the browser.

## Your task

- Define `Note { title, body }` with Serialize + Deserialize.
- GET `/notes` returns one note as JSON; POST `/notes` echoes a note back with status 201.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3004/notes` → JSON list; `curl -X POST -H 'Content-Type: application/json' -d '{"title":"hi","body":"there"}' http://127.0.0.1:3004/notes` → 201 + the same JSON.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
