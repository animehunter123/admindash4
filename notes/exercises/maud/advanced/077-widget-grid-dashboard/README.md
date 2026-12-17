
# 077 — Widget Grids and Hidden Widgets

## Concept

A dashboard grid loops widgets into cards, filtering by visibility rules (login_only widgets vanish for anonymous viewers) BEFORE rendering — hidden means absent from HTML.

## Task

Build widget_grid(widgets: &[Widget], logged_in: bool): filter out login_only widgets for anonymous users, render each remaining widget as a card (title + body Markup + optional footer link), and if filtering empties the grid, render NOTHING at all — not even the section wrapper. Test the all-hidden case returns an empty string.

## Starter

```rust
use maud::{html, Markup};
struct Widget { title: String, body: Markup, login_only: bool }
fn widget_grid(widgets: &[Widget], logged_in: bool) -> Markup { todo!() }
```

## Hints

- Filter in Rust first: let visible: Vec<_> = widgets.iter().filter(...).collect(); then branch on visible.is_empty().
- Returning html! {} (empty Markup) for the hidden case is a legitimate component output.
- Widget bodies as Markup keep widgets composable — a widget can itself contain components.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


