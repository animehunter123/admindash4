# Exercise 17 — Your first Maud template (solution)

**Track A · 17**

## How it works

`html! { ... }` is Maud's macro: tags become function-like
blocks, `(value)` inserts a Rust value (escaped), and plain text in
quotes is literal. The result is a `Markup` value, which Axum sends
as `text/html` (that needs Maud's `axum` feature — see Cargo.toml).
Two things to love: the compiler checks your tag structure, and
every inserted value is HTML-escaped by default, so a post titled
`<script>alert(1)</script>` renders as harmless text. That is the
same escaping admindash4 relies on for board posts and tree titles.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
