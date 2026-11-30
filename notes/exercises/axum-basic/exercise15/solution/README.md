# Exercise 15 — Errors: saying no nicely (solution)

**Track A · 15**

## How it works

Handlers return `Result<Success, Error>` and Axum renders
whichever side comes back — `(StatusCode, String)` is a valid
error response. This is the same shape as admindash4's
`Result<Markup, AppError>`: `AppError` (in `error.rs`) maps
each failure to a status code and a page that names the problem
and points at Manage, instead of a bare 500. Rule: a handler
should never panic on bad input — bad input is an `Err`.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
