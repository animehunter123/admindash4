
# 085 — Mini Project: Board Post Renderer

## Concept

Mini-project rendering one message-board post with metadata, tags, and gated actions.

## Task

Build fn post_card(post, can_edit) rendering an article with title, author line, body, tag chips, and Edit/Delete buttons only when can_edit — admindash4's board, one post at a time.

## Starter

```rust
use maud::{html, Markup};
struct Post { title: String, author: String, body: String, tags: Vec<String> }
fn post_card(p: &Post, can_edit: bool) -> Markup {
    // TODO: article { h3, p.meta, p body, tags, @if can_edit buttons }
}
```

## Hints

- Body text splices escaped — posts are user input.
- Buttons can live in a div.actions inside the @if.
- A pinned-style badge pattern works for any flag you add.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


