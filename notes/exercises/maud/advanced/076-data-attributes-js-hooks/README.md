
# 076 — Data Attributes: Contracts for JS

## Concept

data-* attributes are the typed contract between templates and JavaScript: consistent names (data-action, data-id, data-target) let one delegated handler serve many components.

## Task

Retrofit a node list for drag-and-drop: each row gets data-node-id, data-node-kind (folder/link), draggable state, and buttons with data-action="edit"/"add-child"/"add-sibling". Write the naming contract as a comment block, then a test asserting every row exposes the full attribute set.

## Starter

```rust
use maud::{html, Markup};
struct Node { id: u64, title: String, href: Option<String> }
fn node_row(n: &Node) -> Markup {
    html! { // TODO: li with data-node-id=(n.id) data-node-kind=... + action buttons
    }
}
```

## Hints

- Attribute values from data splice as strings — (n.id) renders the number fine.
- Kind string computed with @let from href.is_some() — one source of truth.
- A delegated JS listener reads dataset.action — your comment should name the actions it must handle.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


