# Exercise 96 — Maud + JSON: the same note, two shapes

**Track A · 96**

## Goal

The data lives once, in a struct. The HTML route renders it with Maud; the JSON route serialises it with serde. They cannot disagree.

## Your task

- Define a `Note` struct and serve it as HTML at `/note` (Maud) and as JSON at `/api/note`.
- Both must carry the same title and body.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3047/note` shows the title in an `<h1>`; `/api/note` returns the same title in JSON.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
