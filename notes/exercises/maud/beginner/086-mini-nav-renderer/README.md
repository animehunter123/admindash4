
# 086 — Mini Project: Nav Renderer

## Concept

Mini-project rendering a full navigation bar from data with an active item.

## Task

Build fn navbar(items, current, logged_in) rendering a header with a logo link, the item links with active highlighting, and a Login or Logout link at the end — the top of every admindash4 page.

## Starter

```rust
use maud::{html, Markup};
fn navbar(items: &[(&str, &str)], current: &str, logged_in: bool) -> Markup {
    // TODO: header { a.logo, nav loop, @if login/logout }
}
```

## Hints

- Compose three earlier patterns: nav list (61), active link (62), login door (21).
- Keep the logo outside the loop — it is not an item.
- Test the active class lands on exactly one link.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


