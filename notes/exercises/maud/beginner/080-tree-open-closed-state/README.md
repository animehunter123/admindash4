
# 080 — Open Sesame, Selectively

## Concept

Tree UI state (which folders are open) is passed down as a set of ids consulted during recursion.

## Task

Give Node an id, and pass a &[u64] of open ids: render a folder's children ul only when its id is in the open set — a tree that unfolds only where poked.

## Starter

```rust
use maud::{html, Markup};
struct Node { id: u64, name: String, children: Vec<Node> }
fn tree(n: &Node, open: &[u64]) -> Markup {
    // TODO: @if open.contains(&n.id) { nested ul }
}
```

## Hints

- contains() on the slice is your membership test inside @if.
- Pass the same open set unchanged into recursive calls.
- Closed folders still render their label — just not their children.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


