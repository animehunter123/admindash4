
# 055 — The Underscore Net

## Concept

The _ placeholder pattern catches everything not matched above it.

## Task

Match a u8 lucky number: print a prize for 3 and for 7, and let the underscore net catch all other numbers with a polite 'no prize'. Test 3, 7 and 42.

## Starter

```rust
fn main() {
    // TODO: a small fn or loop over [3, 7, 42] with a match
}
```

## Hints

- _ must come last or it swallows the specific arms.
- The compiler requires exhaustiveness; _ is how you provide it cheaply.
- Looping over an array of test values keeps main short.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


