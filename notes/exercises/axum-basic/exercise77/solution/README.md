# Exercise 77 — Path II: nested routes (solution)

**Track A · 77**

## How it works

Axum 0.8 writes path parameters as `{name}`, not `:name` — the 0.7 spelling panics at startup. `Path((a, b))` extracts two parameters as a tuple, in route order. A more specific route (`/users/{id}/posts/{pid}`) and a shorter one (`/users/{id}`) can live side by side; Axum picks the longest match. Keep parameter types narrow (`u32` rejects `/users/abc` with a 400) or use `String` and validate yourself.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
