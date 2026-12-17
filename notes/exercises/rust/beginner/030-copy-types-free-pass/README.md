
# 030 — Integers Travel Free

## Concept

Stack-only types like integers implement Copy, so assignment copies instead of moving.

## Task

Assign one integer ticket number to a second variable and print both, then write a comment contrasting this with what happened to the mascot String two exercises ago.

## Starter

```rust
fn main() {
    let ticket_a = 42;
    // TODO: bind ticket_b from ticket_a and print both
}
```

## Hints

- No clone() call is needed for i32.
- Copy happens automatically for types stored entirely on the stack.
- If the compiler stays silent, that silence is the lesson.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


