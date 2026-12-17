
# 026 — Slice and Dice

## Concept

Slices (&[T] and &str) borrow a contiguous run of someone else's data without owning it.

## Task

Write first_word(s: &str) -> &str and max_run(nums: &[i32]) -> &[i32] helpers for a headline trimmer that never allocates. Prove with tests that both work on String, literals, Vec slices, and array slices alike.

## Starter

```rust
fn first_word(s: &str) -> &str {
    // TODO: scan bytes, return a borrowed slice
    todo!()
}
fn main() { let owned = String::from("hello wide world"); println!("{}", first_word(&owned)); }
```

## Hints

- Iterate s.as_bytes() with enumerate to find the first b' '.
- A string slice is just &s[..i] — the borrow checker ties its lifetime to the input.
- For max_run, track the start index and length of the longest equal-value run, then slice once at the end.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


