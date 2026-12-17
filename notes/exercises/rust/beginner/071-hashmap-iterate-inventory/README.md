
# 071 — Wander the Warehouse

## Concept

Iterating a HashMap yields (key, value) pairs in arbitrary order.

## Task

Stock a warehouse HashMap of item names to quantities, iterate it printing one 'item: qty' line per pair, and also print the total quantity summed during the same loop.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let mut stock = HashMap::new();
    // TODO: insert four items, iterate and total
}
```

## Hints

- The loop pattern is for (item, qty) in &stock.
- Do not expect alphabetical order — HashMap order is arbitrary.
- A mut total outside the loop accumulates the sum.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


