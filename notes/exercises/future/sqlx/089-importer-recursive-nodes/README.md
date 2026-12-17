
# 089 — Importer, Step Two: The Recursive Walk

## Concept

Inserting a tree of nodes is a recursive (or explicit-stack) walk that inserts a parent before its children to obtain parent ids.

## Task

Write the recursive node inserter: insert a node with its parent's new id (None at the root), get its id, then recurse into children with that id. Import one real tree from the JSON and print the nodes table with indentation reconstructed from parent_id.

## Starter

```rust
async fn insert_node(pool: &sqlx::PgPool, tree: i64, parent: Option<i64>, node: &Node, pos: i32) -> sqlx::Result<()> {
    // TODO: insert self, then children with parent = my id
    Ok(())
}
```

## Hints

- Recursion in async Rust needs Box::pin on the recursive call — expect the compiler to introduce you.
- The position parameter preserves the JSON array order inside each parent.
- Folders and links differ by kind and by url being NULL — one insert path handles both.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


