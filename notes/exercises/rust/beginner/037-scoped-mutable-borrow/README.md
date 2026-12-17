
# 037 — Borrow in a Bubble

## Concept

Curly-brace scopes end borrows early so a second mutable borrow can follow.

## Task

Append ' Act I' to a play script inside a scope using one mutable borrow, let that borrow expire, then take a fresh mutable borrow to append ' Act II' and print the script.

## Starter

```rust
fn main() {
    let mut script = String::from("Hamlet:");
    // TODO: first &mut borrow inside { } braces
    // TODO: second &mut borrow after the braces
}
```

## Hints

- A bare { } block inside main creates a scope anywhere.
- Name the two borrows differently, or use them and let them drop.
- push_str through each borrow while its scope lasts.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


