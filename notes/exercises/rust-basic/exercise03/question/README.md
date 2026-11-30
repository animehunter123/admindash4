# Exercise 03 — Ownership and borrowing

**Track A · 03**

## Goal

Meet the one Rust idea that confuses everyone at first:
ownership. A value has one owner; passing it to a function moves it.

## Your task

1. Call `shout(title)` twice and make it compile — by changing `shout` to borrow (`&str`) instead of owning (`String`).

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` compiles and prints the title twice — calling `shout` the second time no longer moves it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
