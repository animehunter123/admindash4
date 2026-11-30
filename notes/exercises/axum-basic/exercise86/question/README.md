# Exercise 86 — Mini project: a tiny blog server

**Track A · 86**

## Goal

The Axum track, assembled: routes, state, forms, redirects, and a 404 — a blog in one file.

## Your task

- GET `/` lists posts (title links to `/posts/{id}`); GET `/posts/{id}` shows one post or 404s.
- POST `/posts` from a form adds a post, then redirects to `/`.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3037/` lists the seed post; POST a form and it appears in the list.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
