
# 041 — Display Is for Humans

## Concept

Display is the user-facing format you implement by hand; Debug is the developer format you usually derive, with {:#?} for pretty-printing.

## Task

Give a board Post a hand-written Display that prints '📌 Title (3 tags)' style one-liners for end users, keep derived Debug for logs, and add a format argument demo ({:>20}, {:.2}) in a receipt printer for prices.

## Starter

```rust
use std::fmt;
struct Post { title: String, tags: Vec<String>, pinned: bool }
// TODO: impl fmt::Display for Post by hand
```

## Hints

- Display's fmt writes into f with write! and returns fmt::Result.
- Never implement Display by delegating to Debug output — users deserve better.
- {:>20} right-pads alignment, {:.2} limits precision for floats and strings.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


