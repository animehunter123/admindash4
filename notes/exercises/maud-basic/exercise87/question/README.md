# Exercise 87 — Maud components: one function, many cards

**Track A · 87**

## Goal

A Maud component is a Rust function returning `Markup`. Write it once, call it for every item — that is how admindash4 renders every widget card.

## Your task

- Write `fn card(title: &str, body: &str) -> Markup` rendering a `<div class="card">` with an `<h2>` and a `<p>`.
- Call it twice from the home page with different titles.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3038/` shows two cards, `clock` and `board`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
