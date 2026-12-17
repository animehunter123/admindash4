
# 097 — Mini-Project: Admin Dashboard Page

## Concept

A dashboard composes stats cards, a widget grid, recent activity, and quick actions behind permission gates — the layout/partial discipline of the whole track at once.

## Task

Build an admin dashboard: layout with sidebar nav, a row of four stat cards (users, posts, links, storage — numbers from a Stats struct, formatted by helpers), a widget grid (reuse exercise 77), and a recent-activity list. Managers additionally see a 'Danger zone' card with the three reset buttons (each opening a confirm modal — reuse your modal).

## Starter

```rust
use maud::{html, Markup};
struct Stats { users: usize, posts: usize, links: usize, storage_mb: u64 }
fn dashboard(s: &Stats, manager: bool) -> Markup { todo!() }
```

## Hints

- Stat cards are one partial called four times with (label, value, href) — write it once.
- Danger zone absent (not disabled) for non-managers: assert absence in a test.
- Compose sections as Markup lets first; the final html! should read like a table of contents.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


