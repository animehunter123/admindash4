# Exercise 88 — Maud layouts II: two shells (solution)

**Track A · 88**

## How it works

A layout takes the page body as a `Markup` value — the content is data, not a placeholder string. The layout function builds the `<html>`, `<head>`, and nav once, then splices `(body)` where the page goes. Two layouts are two functions with the same signature, so a route picks its shell by calling the right one. This is the whole trick behind admindash4's `layout.rs`: one shell, every page inside it.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
