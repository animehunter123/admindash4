
# 028 — Class Soup, Served Precisely

## Concept

Maud class shorthand supports toggles like .active[is_active] and dynamic class strings built in Rust, letting several independent states compose on one element.

## Task

Render a kanban column header whose classes combine: always 'col', plus 'col-pinned' when pinned, 'col-full' when at capacity, and 'col-mine' when owned by the viewer — driven by a small struct of bools. Then build one class string in Rust for a second element and splice it via class=(...).

## Starter

```rust
use maud::{html, Markup};
struct ColState { pinned: bool, full: bool, mine: bool }
fn col_header(name: &str, s: &ColState) -> Markup {
    html! { // TODO: div with shorthand toggle classes
    }
}
```

## Hints

- Each toggle is its own shorthand: .col .col-pinned[s.pinned] .col-full[s.full] ...
- Order of classes in output follows your source order — keep base classes first.
- For the Rust-built string, format! the parts conditionally, then use the normal class= attribute.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


