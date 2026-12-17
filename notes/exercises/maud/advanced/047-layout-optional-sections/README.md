
# 047 — Layouts with Optional Rooms

## Concept

Option<Markup> parameters let a layout offer sections (banner, sidebar, footer extras) that callers may omit without placeholder hacks or empty-string checks.

## Task

Extend a layout with banner: Option<Markup> and sidebar: Option<Markup>: render each section's wrapper ONLY when Some (no empty <aside> shells), and switch the main content's class to a wide variant when there's no sidebar. Three call sites demonstrate all combinations.

## Starter

```rust
use maud::{html, Markup};
fn layout_opt(title: &str, banner: Option<Markup>, sidebar: Option<Markup>, body: Markup) -> Markup {
    html! { // TODO: @if let Some(b) = banner { ... } etc; main class depends on sidebar.is_some()
    }
}
```

## Hints

- @if let Some(x) = opt moves the Markup out for splicing — borrow carefully if used twice.
- An empty wrapper element is a real cost: CSS grid/flex gaps and screen-reader noise.
- Derive the layout class with @let before the root element.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


