
# 048 — Debug Goggles

## Concept

#[derive(Debug)] plus {:?} prints a struct's internals for debugging.

## Task

Derive Debug for your Rectangle, print one with {:?} and again with pretty {:#?}, and notice in a comment which you would paste into a bug report.

## Starter

```rust
// TODO: put the derive attribute above the struct
struct Rectangle { width: u32, height: u32 }
fn main() {
    let poster = Rectangle { width: 30, height: 50 };
}
```

## Hints

- The attribute is #[derive(Debug)] on the line above the struct.
- {:?} is compact; {:#?} spreads fields over lines.
- Without the derive, the compiler refuses both formats.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


