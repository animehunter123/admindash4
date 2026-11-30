# Exercise 22 — htmx: post a form and swap the list

**Track A · 22**

## Goal

A form that adds to a list without reloading the page — the
pattern behind board posts, tree edits and Kanban cards.

## Your task

- Render the list + a form posting to `/add` with `hx-target="#list"`.
- Implement `POST /add` returning the re-rendered list fragment; share the rendering function between both handlers.

## Run it

```bash
cargo run
```

## Check you got it right

Open `http://127.0.0.1:3014/`, add an item — it appears without a reload. Or: `curl -d 'name=test' http://127.0.0.1:3014/add` returns the `<ul>`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
