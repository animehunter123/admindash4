
# 038 — First Word, Sliced

## Concept

A string slice &str borrows part of a String without owning it.

## Task

Write a function that takes &str and returns a slice of just the first word (up to the first space). Print the first word of a dramatic sentence, then the whole sentence.

## Starter

```rust
fn first_word(s: &str) -> &str {
    // TODO: find the first space and slice up to it
}
fn main() {
    let sentence = String::from("To borrow or not");
}
```

## Hints

- Iterate s.as_bytes() with enumerate() hunting for b' '.
- Return &s[..i] when you find the space, &s[..] if you never do.
- The returned slice borrows the caller's text.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


