
# 032 — Clone Is a Confession

## Concept

Deriving Clone makes .clone() explicit and potentially expensive; Copy is only for small, plain-data types where duplication is free.

## Task

Audit a small bookmark model: make Point and Rgb derive Copy, keep Node deriving only Clone, and write a function that duplicates a whole tree while counting (via a wrapper or a test comment) why deriving Copy for Node would be a lie. Remove every clone the compiler lets you remove.

## Starter

```rust
#[derive(Debug, Clone)]
struct Node { title: String, children: Vec<Node> }
// TODO: Point + Rgb as Copy types; fn clone_tree(&Node) -> Node
```

## Hints

- Copy requires Clone, and every field must itself be Copy — String and Vec are not.
- If a function only reads a field, borrow it instead of cloning it out.
- grep your own starter for .clone() and justify each survivor in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


