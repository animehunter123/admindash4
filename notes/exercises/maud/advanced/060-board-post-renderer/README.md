
# 060 — Message Board Renderer

## Concept

A board list renderer sorts for display (pinned first) in Rust, then maps posts to card markup — presentation order is data logic, templates just follow.

## Task

Write render_board(posts: &[Post]) that displays pinned posts first (stable within groups), each as a card with pinned badge, tag list, attachment names (files listed, never embedded), and Edit/Delete buttons only when can_manage is true. An all-unpinned list and an empty list both behave sanely.

## Starter

```rust
use maud::{html, Markup};
struct Post { title: String, body: String, tags: Vec<String>, files: Vec<String>, pinned: bool }
fn render_board(posts: &[Post], can_manage: bool) -> Markup { todo!() }
```

## Hints

- Sort a Vec of references with sort_by_key(|p| !p.pinned) — stable sort preserves original order within groups.
- sort_by_key on bool: false < true, so negate to get pinned first.
- Files render as a simple ul of names — the board never inlines file contents.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


