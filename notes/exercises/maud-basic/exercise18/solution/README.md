# Exercise 18 — Maud layout: one shell, many pages (solution)

**Track A · 18**

## How it works

The shell takes the page's *content* as a `Markup` argument
and wraps it — pages never repeat the doctype, nav or footer. That
is exactly `layout::shell` in admindash4: it adds the top bar or
sidebar, the theme, the search box and the footer, and the page
function only builds its own content. When the nav changes, one
function changes, not fifty pages. `(content)` inserts already-built
markup *without* escaping it again — Maud knows it is markup, not
user text.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
