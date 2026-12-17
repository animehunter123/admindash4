
# 038 — Tables That Sort Themselves

## Concept

Sortable headers are links carrying the next sort state (?sort=title&dir=asc) plus an aria-sort attribute and a direction arrow on the active column only.

## Task

Build a users table whose Title/Role/Joined headers are sort links: clicking the active column flips direction, clicking another starts ascending. The active <th> gets aria-sort="ascending"/"descending" and a ▲/▼ marker; others get neither.

## Starter

```rust
use maud::{html, Markup};
struct Sort { col: String, dir: String }
fn header_cell(label: &str, col: &str, cur: &Sort) -> Markup {
    // TODO: th with @if col == cur.col { aria-sort + arrow + flipped href }
    todo!()
}
```

## Hints

- Compute href, arrow, and aria value with @let bindings before the element.
- aria-sort belongs on the th, with values 'ascending'/'descending' (not 'asc').
- Non-active headers link to dir=asc — the predictable default.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


