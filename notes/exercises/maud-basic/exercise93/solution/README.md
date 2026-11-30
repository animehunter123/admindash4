# Exercise 93 — Maud conditional classes: active nav (solution)

**Track A · 93**

## How it works

Maud lets `@if` appear inside an attribute value: `a class=@if active { "active" }` renders the class only when the condition holds. The same trick drives status badges — the class name comes from the data, not from a second template. The rule to keep: compute the boolean in Rust first (`let active = page == "board"`), then let the template only branch on it.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
