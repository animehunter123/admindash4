# Exercise 14 — Forms: reading what the browser posts (solution)

**Track A · 14**

## How it works

A `<form method="post">` sends its fields as
`application/x-www-form-urlencoded` (`name=Lock`). Axum's
`Form<T>` extractor parses that body into a struct — same
idea as `Json<T>`, different content type. `Html(...)`
marks a string as HTML so the browser renders it instead of
showing the tags. (admindash4's Manage forms post exactly
this way — and the v0.0.9 bug was a form whose POST went to
the wrong URL because a `<select name="action">` shadowed
`form.action`. Forms deserve the same care as any API.)

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
