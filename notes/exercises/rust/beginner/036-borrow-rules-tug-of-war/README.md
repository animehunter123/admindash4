
# 036 — Borrow Tug-of-War

## Concept

You may have many immutable borrows OR one mutable borrow at a time — never both.

## Task

Repair the starter's tug-of-war: it tries to hold two reader borrows while also borrowing mutably. Restructure it so the readers finish before the writer borrows, and the final text prints.

## Starter

```rust
fn main() {
    let mut note = String::from("draft");
    let r1 = &note; let r2 = &note;
    // TODO: use r1 and r2 BEFORE borrowing mutably
    // let w = &mut note; // this line starts the fight
}
```

## Hints

- A borrow ends at its last use, not at the end of the block.
- Print r1 and r2 first, then take the mutable borrow.
- Non-lexical lifetimes mean order of use is what matters.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


