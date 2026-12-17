
# 079 — How Deep Are We?

## Concept

Recursive components can pass a depth parameter down to vary rendering.

## Task

Add a depth: usize parameter to the tree function; render each folder label with class level-{depth} built by format!, incrementing depth on recursion — spelunking, but for bookmarks.

## Starter

```rust
use maud::{html, Markup};
struct Node { name: String, children: Vec<Node> }
fn tree(n: &Node, depth: usize) -> Markup {
    // TODO: class=(format!("level-{}", depth)), recurse with depth + 1
}
```

## Hints

- The recursive call passes depth + 1.
- Build the class string before the macro or with @let inside it.
- The public entry point calls the recursive fn with depth 0.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


