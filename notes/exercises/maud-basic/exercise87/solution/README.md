# Exercise 87 — Maud components: one function, many cards (solution)

**Track A · 87**

## How it works

In Maud, a component is just a function: it takes data in and returns `Markup` out. Calling it inside `html!` with `(card("clock", "..."))` splices its output into the page — the parentheses mean 'evaluate this Rust expression and insert the result'. Because it is a normal function, it can take any arguments, loop, or branch; the template and the logic are the same language, so there is no second syntax to learn.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
