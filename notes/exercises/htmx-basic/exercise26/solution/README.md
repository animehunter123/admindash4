# Exercise 26 — Mini dashboard 2: the board (solution)

**Track A · 26**

## How it works

The board is exercises 13 (shared state) + 19 (list
rendering) + 22 (htmx form) stacked: `Arc<Mutex<Vec<Post>>>`
holds the posts, `posts_fragment` renders them, the form posts
to `/board/add` and the handler returns the re-rendered fragment.
What the real board adds on top: persistence to the JSON file
(instead of memory — restart this exercise and the posts are
gone), the login gate (`require_login`), pinning, paging and drag
reordering. The shape is the same; the extras are features, not
a different architecture.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
