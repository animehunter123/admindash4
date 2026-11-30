# Exercise 57 — Traits: shared behaviour

**Track A · 57**

## Goal

A trait is a contract: any type that implements it promises certain methods. `println!` uses the `Display` trait.

## Your task

- Define a trait `Describable` with `fn describe(&self) -> String`.
- Implement it for a `Widget` struct and print the description.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `Widget: clock (enabled)`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
