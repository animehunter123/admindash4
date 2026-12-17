
# 080 — Mini-Project: Find in the Tree

## Concept

Recursive search over a tree enum/struct: check self, then recurse into children, returning the first match by reference.

## Task

For admindash4's bookmark tree (Node { id, title, children } for folders, links as leaf nodes), write find_node(&root, id) -> Option<&Node> and find_path(&root, id) -> Option<Vec<String>> returning the breadcrumb of titles from root to target. Test on a three-level tree with the target buried deep.

## Starter

```rust
#[derive(Debug)]
struct Node { id: u64, title: String, href: Option<String>, children: Vec<Node> }
fn find_node<'a>(root: &'a Node, id: u64) -> Option<&'a Node> { todo!() }
```

## Hints

- Check root.id first, then loop children and return early on the first Some.
- For the path, prepend your own title when a child reports success.
- href: Some marks a link, None a folder — leaves simply have empty children either way.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


