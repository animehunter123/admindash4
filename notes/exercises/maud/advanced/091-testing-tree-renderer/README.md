
# 091 — Mini-Project: Testing the Tree Renderer

## Concept

Recursive renderers get structural tests: nesting depth via substring counts, order preservation via find() positions, and gating via absence assertions.

## Task

Write the test suite your tree_view (exercise 61) deserves: (1) a 3-level tree renders exactly 3 nested <ul> levels — count '<ul' occurrences; (2) sibling order in HTML matches data order via increasing find() indices; (3) can_edit=false output contains no 'class="edit"'; (4) a malicious title renders escaped at depth 3, not just at the top.

## Starter

```rust
// Bring your tree_view + Node from exercise 61.
#[cfg(test)] mod tests {
    use super::*;
    fn sample_tree() -> Vec<Node> { todo!() } // TODO: 3 levels, 3 siblings
    #[test] fn nesting_depth() { todo!() }
}
```

## Hints

- Build ONE shared fixture tree in a helper fn — four tests, one tree definition.
- Order test: collect find() byte indices for each sibling title and assert they're sorted.
- Absence assertions (assert!(!s.contains(...))) are as valuable as presence ones for gating.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


