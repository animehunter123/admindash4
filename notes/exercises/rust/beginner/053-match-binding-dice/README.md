
# 053 — Dice With Bindings

## Concept

Match arms can bind the matched value to a name, and ranges like 2..=6 are patterns too.

## Task

Match a dice roll: 1 prints a critical fumble, 6 prints a jackpot, and any other roll binds to a variable and prints how many steps the pawn moves.

## Starter

```rust
fn main() {
    let roll = 4;
    // TODO: match roll with arms for 1, 6, and the rest
}
```

## Hints

- A bare name as a pattern captures whatever reached it.
- Arm order matters — specific arms before the capturing one.
- The capturing arm can use its variable in a println!.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


