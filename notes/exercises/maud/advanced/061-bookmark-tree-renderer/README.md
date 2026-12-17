
# 061 — The Bookmark Tree Renderer

## Concept

The full recursive tree: folders as <li> with nested <ul>, links as <a>, tags as chips, edit pencils gated by a flag — admindash4's navbar in one function.

## Task

Build tree_view(nodes: &[Node], can_edit: bool) rendering nested lists: folders show a 📁 + title + child count, links show title + href + tag chips, and managers get a pencil <a class="edit"> per node linking to its edit route. Links open with rel="noopener" when they start with http.

## Starter

```rust
use maud::{html, Markup};
struct Node { id: u64, title: String, href: Option<String>, tags: Vec<String>, children: Vec<Node> }
fn tree_view(nodes: &[Node], can_edit: bool) -> Markup { todo!() }
```

## Hints

- Recursion: the folder branch splices (tree_view(&n.children, can_edit)) inside a nested ul.
- Distinguish folder vs link by href.is_none() — one @if/@else at the top of the loop body.
- rel="noopener" conditional: @if n.href.as_deref().map_or(false, |h| h.starts_with("http")) on the anchor — or compute @let first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


