
# 082 — Mini-Project: Flatten the Tree

## Concept

A depth-first walk with an accumulator (and a path stack) flattens nested trees into rows — the shape search indexes and exports are built from.

## Task

Flatten a bookmark tree into Vec<FlatRow> where each row carries the link's title, href, depth, and full breadcrumb ('Bookmarks / Dev / Rust'), skipping folder rows themselves but including their names in breadcrumbs. Preserve document order exactly.

## Starter

```rust
struct FlatRow { title: String, href: String, depth: usize, crumb: String }
fn flatten(root: &Node, out: &mut Vec<FlatRow>, trail: &mut Vec<String>) {
    todo!() // TODO: push self to trail, recurse, pop
}
```

## Hints

- Push the current title onto trail before recursing and pop it after — the classic backtracking rhythm.
- Join the trail with ' / ' at row-creation time to snapshot the breadcrumb.
- Depth is just trail.len() at the moment you emit the row.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


