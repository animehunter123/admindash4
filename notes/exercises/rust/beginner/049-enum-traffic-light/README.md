
# 049 — Traffic Light Enum

## Concept

Enums let a value be one of a fixed set of variants.

## Task

Define a TrafficLight enum with Red, Yellow and Green, write a function that returns how many seconds each light lasts using the variants, and print all three durations.

## Starter

```rust
enum TrafficLight { // TODO: Red, Yellow, Green
}
fn seconds(light: TrafficLight) -> u32 {
    // TODO: decide per variant — match arrives soon, if-chains work too
}
fn main() {}
```

## Hints

- Variants are named like TrafficLight::Red.
- An enum value is exactly one variant at a time.
- For now, a chain comparing with matches! or sequential logic is fine; the next exercises formalize match.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


