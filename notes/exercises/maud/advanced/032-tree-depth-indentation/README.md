
# 032 — Trees with a Sense of Depth

## Concept

Passing a depth parameter through a recursive renderer lets markup express nesting visually (padding, indent classes) as well as structurally (nested lists).

## Task

Extend a recursive bookmark-tree renderer to take depth: usize, emitting style padding proportional to depth for a flat-list view, AND a properly nested <ul> view — both from the same Node data. Cap the flat view's indent at depth 6 so a pathological tree can't push text off the planet.

## Starter

```rust
use maud::{html, Markup};
struct Node { title: String, href: Option<String>, children: Vec<Node> }
fn flat_rows(n: &Node, depth: usize) -> Markup { todo!() }
fn nested_list(n: &Node) -> Markup { todo!() }
```

## Hints

- Compute the style string in Rust: format!("padding-left: {}rem", depth.min(6) as f32 * 1.25).
- The nested view needs no depth — the <ul> nesting IS the indentation.
- Recursion in maud is just a function calling itself and splicing the result.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


