
# 050 — Fragments and Full Pages

## Concept

One component can serve as a full page (wrapped in a layout) or as an htmx-style fragment (returned bare) — a flag or separate thin wrapper decides, the content component stays single-sourced.

## Task

Build board_fragment(posts) rendering just the post list, and board_page(posts) wrapping it in your layout. A handler-shaped function board_response(posts, fragment: bool) -> Markup picks between them. Test that the fragment contains no <html> and the page contains the fragment verbatim.

## Starter

```rust
use maud::{html, Markup};
struct Post { title: String }
fn board_fragment(posts: &[Post]) -> Markup { todo!() }
fn board_page(posts: &[Post]) -> Markup { todo!() }
fn board_response(posts: &[Post], fragment: bool) -> Markup { todo!() }
```

## Hints

- board_page should CALL board_fragment and splice it — duplication is failure here.
- Verbatim containment test: page.into_string().contains(&fragment_html).
- The fragment flag mirrors an HX-Request header check in a real handler — note that in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


