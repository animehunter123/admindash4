
# 052 — Coin Sorter Match

## Concept

match compares a value against patterns and runs the matching arm; arms must be exhaustive.

## Task

Define a Coin enum (Penny, Nickel, Dime, Quarter) and a value_in_cents function using match. Print the value of every coin in your pocket.

## Starter

```rust
enum Coin { Penny, Nickel, Dime, Quarter }
fn value_in_cents(coin: Coin) -> u32 {
    // TODO: match coin { ... }
}
fn main() {}
```

## Hints

- Each arm is Pattern => value, separated by commas.
- Delete one arm and read the compiler's non-exhaustive error.
- match here is an expression — it can be the function's last line.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


