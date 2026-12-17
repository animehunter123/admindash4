
# 089 — Project: Market Basket

## Concept

Project combining a HashMap price list, a Vec shopping list, and a total computed with safe lookups.

## Task

Price five market items in a HashMap, put four items (one deliberately unpriced) in a Vec basket, and total the basket using get with a default so the mystery item costs 0 and gets a printed warning.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let mut prices = HashMap::new();
    // TODO: price the items, build the basket, total it
}
```

## Hints

- Loop over &basket and look each item up in prices.
- Match on the Option from get to print the warning for None.
- Keep money as integer cents to dodge float surprises.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


