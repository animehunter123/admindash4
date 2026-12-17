
# Maud 024 - Building a Tree View with State

> Track: Maud · Exercise 24 of 25 · Hints only - no solutions.

## Concept

Tree views add UI state to recursion: folders can be open/closed (a set of open ids passed down), current page highlighted, and edit pencils shown to managers only. State travels as a parameter, not a global.

## Task

Extend render_node: nodes get ids, fn render_tree(nodes, open: &HashSet<u64>, current_id: u64, can_edit: bool) -> Markup - closed folders render children hidden (class or omitted - pick one and comment), current link gets class active, edit pencil link @if can_edit.

## Starter snippet

```rust
use maud::{html, Markup};
use std::collections::HashSet;
// TODO: Node2 with ids + render_tree
```

## Hints

- Pass the same open/current/can_edit down every recursive call unchanged.
- Pencil href pattern: /admin/nodes/{id}/edit - splice the id.

## Check yourself

Open/closed, active, and pencil visibility all follow the parameters.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


