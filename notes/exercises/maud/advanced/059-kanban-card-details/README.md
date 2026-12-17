
# 059 — Kanban Cards with Baggage

## Concept

A rich card composes many small pieces — tag chips, attachment count, assignee avatar, due-state class — each a tiny conditional, none allowed to break the card when absent.

## Task

Build the definitive kanban card: title, optional description preview (first 80 chars + '…' when truncated), tag chips loop, footer with attachment count (only if > 0), avatar (reuse initials avatar), and an overdue class toggle when due_ts < now && !done. Every optional piece gets a present AND absent test.

## Starter

```rust
use maud::{html, Markup};
struct CardFull { title: String, desc: String, tags: Vec<String>, files: usize, assignee: String, due: u64, done: bool }
fn card_full(c: &CardFull, now: u64) -> Markup { todo!() }
```

## Hints

- Truncation is Rust work: a helper fn preview(&str) -> String before the template.
- Char-boundary trap: slicing &desc[..80] panics mid-emoji — use chars().take(80).collect().
- Compose: (avatar(&c.assignee, "sm")) splices your earlier component directly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


