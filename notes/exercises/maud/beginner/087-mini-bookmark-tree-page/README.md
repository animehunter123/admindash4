
# 087 — Mini Project: Bookmark Tree Page

## Concept

Mini-project: a full page whose body is the recursive bookmark tree inside the shared layout.

## Task

Using your layout function and recursive tree function, render a complete bookmarks page for a small two-level tree — folders, links, doctype and all.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
struct Node { name: String, url: Option<String>, children: Vec<Node> }
fn tree(n: &Node) -> Markup { todo!() }
fn bookmarks_page(roots: &[Node]) -> Markup {
    // TODO: layout + @for roots { (tree(r)) }
}
```

## Hints

- The page function loops roots; the tree function handles depth.
- Wrap roots in a top-level ul so the HTML nests validly.
- Reuse your layout from exercise 35 rather than rebuilding the shell.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


