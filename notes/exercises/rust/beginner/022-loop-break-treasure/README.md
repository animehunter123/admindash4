
# 022 — Loop Until Treasure

## Concept

loop repeats forever until break, and break can hand back a value.

## Task

Dig with a loop: each dig increments a counter, and on dig 4 you strike treasure and break with the counter as the loop's value. Print how many digs it took.

## Starter

```rust
fn main() {
    let mut digs = 0;
    // TODO: let found = loop { ... };
}
```

## Hints

- break value; passes that value out of the loop expression.
- Increment before you test, or the count will be off by one.
- Assign the whole loop to a variable with let.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


