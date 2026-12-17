
# 031 — Three Flavors of self

## Concept

&self borrows, &mut self borrows mutably, and self consumes — the receiver type is a method's ownership contract.

## Task

Model a coffee loyalty card three ways: stamp() needs &mut self, balance() takes &self, and redeem() consumes self and returns a receipt String so a spent card cannot be reused. Let the compiler be your bouncer: try calling balance after redeem in a commented-out line.

## Starter

```rust
struct LoyaltyCard { stamps: u32 }
impl LoyaltyCard {
    // TODO: balance(&self), stamp(&mut self), redeem(self) -> String
}
```

## Hints

- A consuming method makes later calls a compile error — that is the feature, not a bug.
- redeem can format! using self.stamps before self is dropped.
- Keep the commented-out misuse in the file with a note on the error it produces.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


