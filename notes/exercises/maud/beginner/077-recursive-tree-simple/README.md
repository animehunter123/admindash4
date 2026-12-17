
# 077 — Folders Within Folders

## Concept

A recursive component renders a node, then calls itself for each child.

## Task

Define struct Node { name: String, children: Vec<Node> } and fn tree(n: &Node) -> Markup rendering the name in an li and, if children exist, a nested ul of recursive calls — admindash4's bookmark tree, sprouting.

## Starter

```rust
use maud::{html, Markup};
struct Node { name: String, children: Vec<Node> }
fn tree(n: &Node) -> Markup {
    // TODO: li { (n.name) @if !n.children.is_empty() { ul { @for c in &n.children { (tree(c)) } } } }
}
```

## Hints

- The function calls itself inside its own html! — that is the whole trick.
- Guard the nested ul with an is_empty check to avoid empty lists.
- Pass children by reference so the tree is not consumed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


