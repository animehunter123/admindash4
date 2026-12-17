
# 078 — A Tree With Destinations

## Concept

Recursive tree nodes can be folders (with children) or links (with a url), branched by Option or enum.

## Task

Extend the tree: Node gains url: Option<String>; render a link when url is Some and a span folder label when None, still recursing into children — a bookmark tree where folders hold and leaves travel.

## Starter

```rust
use maud::{html, Markup};
struct Node { name: String, url: Option<String>, children: Vec<Node> }
fn tree(n: &Node) -> Markup {
    // TODO: @if let Some(u) = &n.url { a } @else { span } plus recursion
}
```

## Hints

- Branch on the Option before worrying about children.
- Both branches live in the same li, followed by the optional nested ul.
- Match admindash4's shape: folders and links share one Node type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


