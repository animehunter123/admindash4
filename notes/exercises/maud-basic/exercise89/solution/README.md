# Exercise 89 — Maud forms: render what the user typed (solution)

**Track A · 89**

## How it works

Maud renders attributes with `(value)` interpolation, so `input value=(name)` fills the field from a variable — and Maud escapes it, so a quote in the name cannot break out of the attribute. Re-rendering the form with the submitted values is the server-side way to keep user input after a validation error: the browser never has to remember anything. The pattern is render → submit → validate → re-render with values and errors.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
