# Exercise 86 — Mini project: a tiny blog server (solution)

**Track A · 86**

## How it works

A blog is the CRUD shape with HTML instead of JSON: the list handler renders links, the detail handler looks up by index and returns a 404 tuple when it misses, and the create handler takes a `Form`, pushes to the shared `Vec`, and returns `Redirect::to("/")` — POST-redirect-GET again, so a refresh never double-posts. The state type `Arc<Mutex<Vec<Post>>>` is the same one from exercises 13, 74, and 82; only the rendering changed.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
