
# 039 — Slice the Middle Chunk

## Concept

Range syntax [start..end] slices Strings and arrays by byte or element index.

## Task

From the word 'borrowchecker', slice out and print 'borrow' and 'checker' as two separate slices, plus the middle two characters as a third.

## Starter

```rust
fn main() {
    let word = String::from("borrowchecker");
    // TODO: take three slices and print them
}
```

## Hints

- String slices index bytes; this word is pure ASCII so bytes equal chars.
- The end index is excluded from the slice.
- Bind each slice to a variable with a &word[..] expression.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


