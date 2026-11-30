# Exercise 73 — Static files: serve a folder

**Track A · 73**

## Goal

HTML, CSS, and JS files are served straight from disk — no handler needed. admindash4 serves its whole `frontend/dist` this way.

## Your task

- Serve the `static/` folder at `/static` with `ServeDir`, and add an `index.html` there.
- The home handler links to `/static/hello.txt`; create that file too.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3024/static/hello.txt` prints `hello from a file`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
