
# 057 — Box<dyn Error> and Context Clues

## Concept

Box<dyn Error> erases error types for quick prototyping, while attaching context strings ('while loading bookmarks') preserves the story that type-erasure throws away.

## Task

Write a scrappy import tool whose internals return Box<dyn Error>, then wrap each fallible step with a small context helper of your own (a trait or function adding 'while doing X' text). Compare in a comment what you gained and lost versus the named StoreError enum.

## Starter

```rust
type BoxResult<T> = Result<T, Box<dyn std::error::Error>>;
fn import(path: &str) -> BoxResult<usize> { todo!() }
// TODO: a Context-style helper that prefixes step descriptions
```

## Hints

- Box<dyn Error> accepts any error with ? — no From impls needed.
- A helper like .ctx("reading file") can map_err into a new error carrying both messages.
- Callers can no longer match on variants — that's the trade you're documenting.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


