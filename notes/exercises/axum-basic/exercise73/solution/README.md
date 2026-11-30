# Exercise 73 — Static files: serve a folder (solution)

**Track A · 73**

## How it works

`nest_service("/static", ServeDir::new("static"))` mounts a file server at that prefix: a request for `/static/hello.txt` reads `static/hello.txt` from disk. ServeDir handles content types, 404s for missing files, and range requests for free. It is a service, not a route, which is why it nests instead of routing — it answers any path under its prefix.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
