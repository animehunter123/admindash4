
# 026 — Bookmarks on Parade

## Concept

@for over structs splices fields of each item.

## Task

Given Vec<Bookmark> with title and url fields, render a ul of links — the seed of admindash4's bookmark lists.

## Starter

```rust
use maud::{html, Markup};
struct Bookmark { title: String, url: String }
fn list(items: &[Bookmark]) -> Markup {
    // TODO: @for b in items { li { a href=(b.url) } }
}
```

## Hints

- Access fields inside splices: (b.title) and (b.url).
- Iterate by reference so the Vec is not consumed.
- The anchor's href and text come from the same item.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


