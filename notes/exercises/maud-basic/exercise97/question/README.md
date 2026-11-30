# Exercise 97 — Mini project: a Maud bookmark list

**Track A · 97**

## Goal

The Maud track, assembled: a page of bookmarks with tags and a server-side search box — a small slice of the real dashboard.

## Your task

- Render bookmarks (title, url, tags) as cards with links and tag chips.
- Filter them with `?q=` — matching title, url, or any tag — and keep the query in the search box.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3048/?q=rust'` shows only the Rust bookmarks; the search box still contains `rust`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
