
# 020 — Weather Ladder

## Concept

else if chains test conditions in order until one matches.

## Task

Given a temperature, print outfit advice using a ladder: below 0 a parka, below 10 a coat, below 20 a jumper, otherwise shorts — and test it at -5, 7, 15 and 26.

## Starter

```rust
fn outfit(temp: i32) {
    // TODO: build the else if ladder
}
fn main() {
    outfit(-5); outfit(7); outfit(15); outfit(26);
}
```

## Hints

- The first true condition wins; later branches are skipped.
- Order matters: test the coldest case first.
- The final else needs no condition.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


