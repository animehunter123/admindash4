
# 099 — Project: Inventory Report

## Concept

Project combining a struct, HashMap of structs, entry-style updates and a formatted report loop.

## Task

Define an Item struct (name, qty, price_cents), store four in a HashMap keyed by SKU, apply a delivery that raises one item's qty via a mutable get, and print a report with each line's total value and a grand total.

## Starter

```rust
use std::collections::HashMap;
struct Item { name: String, qty: u32, price_cents: u32 }
fn main() {
    let mut stock: HashMap<String, Item> = HashMap::new();
    // TODO: insert, restock one, report
}
```

## Hints

- get_mut returns Option<&mut Item> — if let it to restock safely.
- Line total is qty times price_cents, both read from the struct.
- Accumulate the grand total during the same report loop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


