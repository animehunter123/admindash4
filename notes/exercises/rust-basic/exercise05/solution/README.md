# Exercise 05 — Result and Option (solution)

**Track A · 05**

## How it works

`Result<T, E>` is `Ok(T)` or `Err(E)`; `Option<T>` is `Some(T)`
or `None`. `match` forces you to handle both arms — that is the
whole trick: errors become values you cannot forget. `?` is
shorthand for 'return the Err to my caller if this failed'.
`map_err` converts one error type into another. admindash4
handlers return `Result<Markup, AppError>` for exactly this
reason: a failed handler becomes a proper error page, never a
crash. Note: `?` in `main` needs `fn main() -> Result<(), ...>`
in real code — the solution uses it inside `main` returning
`Result<(), String>`; check the file.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
