
# Rust 007 - Enums & Option

> Track: Rust · Exercise 7 of 25 · Hints only - no solutions.

## Concept

Enums model 'one of these variants', each carrying different data. Option<T> is an enum: Some(T) or None - Rust's replacement for null.

## Task

Model a link target as enum Target { External(String), Internal(String), Folder }. Write is_clickable(&Target) -> bool (folders are not). Then find a title in a Vec<String> returning Option<&String>, handling both cases at the call site.

## Starter snippet

```rust
enum Target { External(String), Internal(String), Folder }
// TODO
```

## Hints

- Match on the enum to get at the data inside a variant.
- Vec::iter().find(...) already returns an Option - use it, do not hand-roll a loop first.

## Check yourself

is_clickable is correct for all three variants; the find handles Some and None visibly.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


