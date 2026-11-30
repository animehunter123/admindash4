# Exercise 81 — Error pages: a friendly 404

**Track A · 81**

## Goal

The default 404 is an empty body. A fallback handler turns it into a page that tells the visitor what went wrong and where to go.

## Your task

- Add a fallback that answers every unknown path with status 404 and a small HTML page naming the path.
- Keep `/` working normally.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -i http://127.0.0.1:3032/nope` shows `404` and a page mentioning `/nope`; `/` still works.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
