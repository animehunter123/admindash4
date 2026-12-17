
# Rust 002 - Copy vs Move Types

> Track: Rust · Exercise 2 of 25 · Hints only - no solutions.

## Concept

Small scalar types (i32, bool, char, small tuples of them) are Copy: assignment copies the bits. Heap types like String/Vec move instead. Knowing which is which predicts most beginner borrow errors.

## Task

Write code with an i32 page size, a bool, and a String label. Use each twice after assignment. Make the scalars work naturally, and fix the String case with the smallest change you can justify.

## Starter snippet

```rust
fn main() {
    let page_size = 20;
    let a = page_size;
    println!("{page_size} {a}");
    let label = String::from("Admin");
    let b = label;
    // TODO: make both label and b printable, with a comment why
}
```

## Hints

- Ask: does this type own heap memory? If yes, it almost certainly is not Copy.
- #[derive(Copy)] only works when every field is Copy.

## Check yourself

Both scalars and the String print, and your comment correctly names why.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


