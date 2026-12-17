
# Rust 004 - Borrowing: Mutable References

> Track: Rust · Exercise 4 of 25 · Hints only - no solutions.

## Concept

&mut T gives exclusive, temporary write access: only one mutable borrow at a time, and no immutable borrows while it lives. This rule prevents data races at compile time.

## Task

Write rename(old: &mut String, new_name: &str) and push_title(list: &mut Vec<String>, t: String). In main, rename a board title and push two titles, printing after each step. Deliberately create (then fix, leaving a comment) a case with two overlapping mutable borrows.

## Starter snippet

```rust
fn main() {
    let mut title = String::from("Bord");
    // TODO
}
```

## Hints

- Both the binding and the borrow must be mut.
- End one borrow (last use) before starting the next.

## Check yourself

Program compiles, prints the renamed title and final list, comment explains exclusivity.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


