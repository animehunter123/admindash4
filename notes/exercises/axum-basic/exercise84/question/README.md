# Exercise 84 — Content negotiation: JSON or HTML?

**Track A · 84**

## Goal

One handler, two answers: browsers asking for HTML get a page, scripts asking for JSON get data. The `Accept` header decides.

## Your task

- Serve a note at `/note`: return HTML when the `Accept` header contains `text/html`, JSON otherwise.
- Both answers carry the same title and body.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -H 'Accept: text/html' http://127.0.0.1:3035/note` returns HTML; plain `curl` returns JSON.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
