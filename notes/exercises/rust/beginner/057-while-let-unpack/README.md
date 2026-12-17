
# 057 — while let Unpacking

## Concept

while let keeps looping while a pattern matches, handy for draining stacks.

## Task

Push 1, 2 and 3 onto a Vec used as a stack, then use while let with pop() to print them as they come off — 3, 2, 1, like a countdown of snacks.

## Starter

```rust
fn main() {
    let mut stack = Vec::new();
    // TODO: push three values
    // TODO: while let Some(top) = stack.pop() { ... }
}
```

## Hints

- pop() returns Option<T>: Some until the Vec is empty, then None.
- The loop ends by itself when the pattern stops matching.
- The stack needs mut for both push and pop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


