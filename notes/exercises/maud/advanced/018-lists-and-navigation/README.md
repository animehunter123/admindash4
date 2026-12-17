
# Maud 018 - Navigation Trees (Recursive Markup)

> Track: Maud · Exercise 18 of 25 · Hints only - no solutions.

## Concept

Link trees are recursive data (folder -> children). A recursive render function - folder renders its children by calling itself - produces nested ul markup. This is admindash4's Bookmarks/Administrative tree rendering in miniature.

## Task

Define enum Node { Link { title: String, url: String }, Folder { name: String, children: Vec<Node> } } and fn render_node(n: &Node) -> Markup (match: link -> li>a; folder -> li>span + ul of rendered children). Render a 3-level tree.

## Starter snippet

```rust
use maud::{html, Markup};
enum Node { Link { title: String, url: String }, Folder { name: String, children: Vec<Node> } }
// TODO: recursive render_node
```

## Hints

- Recursion through a Markup-returning fn is ordinary Rust recursion.
- @for child in children { (render_node(child)) } inside the folder branch.

## Check yourself

Nested ul structure matches the data depth; links and folders both appear.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


