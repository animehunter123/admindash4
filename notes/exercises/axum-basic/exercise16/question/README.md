# Exercise 16 — Mini project: a notes JSON API

**Track A · 16**

## Goal

Everything from exercises 09–15 in one small API: routing,
JSON, shared state, errors. This is a CopyPasta in miniature.

## Your task

- Implement list / create / get-one / delete for notes (id = the Vec index).
- Test every route with curl, including a 404 for a missing id.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3008/notes` lists; POST a note and GET it back by id; delete it and check it 404s afterwards.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
