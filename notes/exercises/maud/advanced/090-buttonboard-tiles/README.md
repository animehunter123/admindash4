
# 090 — Mini-Project: Button Board Tiles

## Concept

A button board is a tile grid: folder tiles (with child counts, linking into the folder) and link tiles (external anchors), visually uniform, structurally distinct.

## Task

Render a Button Board page from tree nodes at one level: folder tiles show 📁, name, and 'N items' (recursive descendant count via a helper), link tiles show a favicon-ish letter avatar (first letter of title in a styled span) + name, all in a <ul class="tiles">. An Autosort ON indicator chip appears when a flag is set, and an 'Add' tile (a button, dashed style) ends the grid for managers.

## Starter

```rust
use maud::{html, Markup};
struct Node { title: String, href: Option<String>, children: Vec<Node> }
fn count_descendants(n: &Node) -> usize { todo!() }
fn board_tiles(nodes: &[Node], autosort: bool, can_edit: bool) -> Markup { todo!() }
```

## Hints

- Folder vs link branches share the tile <li> shell — factor the shell or accept two li shapes with a shared class.
- First-letter avatar: title.chars().next() — handle empty titles with '?'.
- The Add tile is a <button> not an <a> — it opens an editor, it doesn't navigate.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


