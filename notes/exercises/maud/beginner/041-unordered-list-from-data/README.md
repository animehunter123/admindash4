
# 041 — Shopping List From a Vec

## Concept

A ul built with @for over owned data is the basic list-from-data pattern.

## Task

Given Vec<String> groceries, render a ul.groceries with one li per item — milk, eggs, and the inevitable biscuits nobody wrote down but everybody expects.

## Starter

```rust
use maud::{html, Markup};
fn groceries(items: Vec<String>) -> Markup {
    // TODO: ul with @for over &items
}
```

## Hints

- Iterate &items so the Vec survives the call.
- String items splice escaped — safe for user-typed groceries.
- Put the class on the ul, not on every li.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


