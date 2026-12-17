
# 081 — Mini-Project: Surgery on the Tree

## Concept

Mutable recursive search mirrors the borrowed version with &mut: find the parent folder by id, then push a new child — borrow checker permitting.

## Task

Write insert_node(root: &mut Node, parent_id, new_node) -> Result<(), String> that inserts under the named folder and errors if the parent is a link or missing, plus rename_node(root, id, new_title) -> bool. Test that a failed insert leaves the tree untouched.

## Starter

```rust
fn insert_node(root: &mut Node, parent_id: u64, new_node: Node) -> Result<(), String> {
    todo!() // TODO: recurse with &mut children
}
```

## Hints

- Iterate children with iter_mut() and recurse into the first that reports success.
- Check 'is this a link?' via href.is_some() before pushing children into it.
- Return Err only after the whole subtree has been searched — structure the recursion accordingly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


