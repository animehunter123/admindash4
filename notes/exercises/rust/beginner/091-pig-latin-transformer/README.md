
# 091 — Pig Latin Transformer

## Concept

Project combining char iteration, String building, and first-letter rules from chapter 8.

## Task

Convert 'rust is fun' word by word: words starting with a vowel get '-hay' appended, others move their first letter to the end plus '-ay'. Print the transformed sentence.

## Starter

```rust
fn pig_word(word: &str) -> String {
    // TODO: inspect word.chars().next(), build with format!
}
fn main() {
    // TODO: map pig_word over split_whitespace and join
}
```

## Hints

- Slicing word[1..] gives everything after the first ASCII letter.
- Check membership in a vowels array or a match on the first char.
- Collect transformed words into a Vec and join with spaces.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


