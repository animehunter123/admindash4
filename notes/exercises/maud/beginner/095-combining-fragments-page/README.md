
# 095 — Fragments Assemble!

## Concept

A page composes by splicing independent fragment functions for each panel.

## Task

Build a dashboard page from three fragment functions (stats, recent posts, quick links) spliced into a layout's main in order — a control panel assembled from spare parts.

## Starter

```rust
use maud::{html, Markup};
fn stats() -> Markup { todo!() }
fn recent() -> Markup { todo!() }
fn links() -> Markup { todo!() }
fn dashboard() -> Markup {
    // TODO: splice all three inside main
}
```

## Hints

- Each fragment is independent — write and test them separately.
- Order of splices is order on the page.
- Sections with headings make fragments navigable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


