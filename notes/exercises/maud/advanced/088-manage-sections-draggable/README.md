
# 088 — Mini-Project: Draggable Manage Rows

## Concept

A reorder UI renders rows with drag handles (grip element), data ids, and a hidden order field the form submits — the markup carries everything the save handler needs.

## Task

Render the Manage 'Pages & sections' list: each app row has a grip span (⠿, aria-hidden), name, visibility select (Shown/Hidden per login state — simplify to one select), a data-app-id, draggable="true", and the whole list sits in a form with a hidden input name="app_order" whose value is the comma-joined ids in current order.

## Starter

```rust
use maud::{html, Markup};
struct AppRow { id: String, name: String, visible: bool }
fn manage_sections(apps: &[AppRow]) -> Markup {
    // TODO: @let order = ids joined; form { hidden input + @for rows }
    todo!()
}
```

## Hints

- Join ids in Rust: apps.iter().map(|a| a.id.as_str()).collect::<Vec<_>>().join(",").
- The hidden order input is the server's source of truth after drags — JS updates it, markup initializes it.
- Grip gets aria-hidden="true" and the row itself should be keyboard-reorderable in a fuller version — note it as a TODO comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


