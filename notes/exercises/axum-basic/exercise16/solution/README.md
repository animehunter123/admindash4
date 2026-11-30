# Exercise 16 — Mini project: a notes JSON API (solution)

**Track A · 16**

## How it works

The four handlers are the four patterns from this section:
`State<Arc<Mutex<Vec<Note>>>>` for shared data, `Json<T>`
for bodies, `Path<usize>` for ids, `Result<_, (StatusCode,
String)>` for not-found. Two details worth noticing: the
lock is held only while the Vec is touched (clone out, drop
the guard — never hold a Mutex across an `.await`), and the
id is the Vec index, so deleting shifts later ids — a real
app would use a stable id (admindash4 uses string ids like
`welcome1`). The next section swaps JSON for HTML: same
handlers, Maud templates instead of `Json`.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
