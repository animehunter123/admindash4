# Exercise 48 — The other side: a tiny JSON API in Python (solution)

**Track B · 48**

## How it works

`server.py` is `http.server` from the standard library:
`do_GET`/`do_POST` handle requests, `json.dumps`/`json.loads`
convert, and the notes live in a module-level list — the Python
twin of Rust's `Arc<Mutex<Vec<Note>>>` (exercise A16). The
browser cannot tell which language serves the API: the contract
is the URL + the JSON shape, nothing else. That is why the same
page works against the Python server here and the Axum server
in Track A. (The `ThreadingHTTPServer` matters: the plain
`HTTPServer` handles one request at a time, so a slow request
would freeze the page load.)

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
