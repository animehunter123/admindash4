
# 059 — pub Opens the Shed

## Concept

Items are private by default; pub makes a module item visible to outside code.

## Task

Your garden module's water function refuses to be called from main. Fix it with the smallest possible change, then also expose a public constant for the hose length and print it.

## Starter

```rust
mod garden {
    fn water() { println!("Watering the kale"); }
}
fn main() {
    garden::water();
}
```

## Hints

- One three-letter keyword before fn is the whole fix.
- Constants inside modules follow the same privacy rule.
- Privacy is checked per item, not per module.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


