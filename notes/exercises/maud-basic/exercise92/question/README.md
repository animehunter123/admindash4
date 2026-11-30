# Exercise 92 — Maud partials: one renderer, two routes

**Track A · 92**

## Goal

One function renders the list; the full page calls it inside a shell and the fragment route returns it bare. Same code, two uses — the htmx rule from exercise 22, in Maud.

## Your task

- Write `fn note_list(notes: &[&str]) -> Markup` rendering a `<ul>`.
- GET `/` shows the list inside a full page; GET `/notes` returns just the list.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3043/notes` returns only the `<ul>`; `/` returns a full page containing it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
