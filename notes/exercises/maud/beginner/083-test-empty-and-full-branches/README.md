
# 083 — Both Doors of the @if

## Concept

Branching templates need a test per branch: empty and non-empty inputs.

## Task

For an inbox function that shows No mail or a list, write two tests — one asserting the empty message for an empty slice, one asserting an item appears for a filled slice.

## Starter

```rust
use maud::{html, Markup};
fn inbox(msgs: &[&str]) -> Markup { todo!() }
#[test]
fn empty_inbox() { /* TODO */ }
#[test]
fn full_inbox() { /* TODO */ }
```

## Hints

- First implement inbox with @if/@else, then test it.
- Name tests after the branch they cover.
- Assert distinctive text unique to each branch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


