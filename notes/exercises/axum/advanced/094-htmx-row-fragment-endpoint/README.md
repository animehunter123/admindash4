
# 094 — One Row, Fresh Off the Server

## Concept

Fragment endpoints return exactly the HTML a swap target needs — here, one <tr> or card for a just-edited item, reusing the same render fn as the full list.

## Task

Write render_node_row(&Node) -> String used both by GET /nodes (full list page) and POST /nodes/{id}/rename, which returns only the renamed row's fragment for an outerHTML swap.

## Starter

```rust
fn render_node_row(n: &Node) -> String { todo!() }
async fn rename(Path(id): Path<u64>, Form(f): Form<RenameForm>) -> Html<String> { todo!() }
```

## Hints

- One render fn, two callers — duplication here is the bug this prevents.
- The fragment should carry the node's id in an attribute so HTMX targets it.
- Escape the title when interpolating; note the escaping choice in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


