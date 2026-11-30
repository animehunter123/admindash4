# Exercise 72 — Response headers and status codes (solution)

**Track A · 72**

## How it works

Axum handlers return anything implementing `IntoResponse`, and a tuple `(StatusCode, HeaderMap, Body)` is one of them — the parts combine in order. `HeaderMap::new()` plus `.insert(name, value)` builds the headers; header values must be valid ASCII, so `.parse().unwrap()` is the usual construction. Status codes are semantic: 201 means the server created something, 410 means it is gone for good.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
