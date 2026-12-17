
# 046 — One Layout, Two Nav Modes

## Concept

A layout component can branch on a config enum (NavMode::Side / NavMode::Top) to place the same nav Markup in different skeletons — the nav itself is built once.

## Task

Build layout(mode, nav: Markup, body: Markup) rendering a sidebar skeleton (aside + main) or a topbar skeleton (header + main) around the identical nav markup, with a body class recording the mode for CSS. Test that the nav HTML substring appears verbatim in both variants.

## Starter

```rust
use maud::{html, Markup};
#[derive(Clone, Copy)] enum NavMode { Side, Top }
fn layout(mode: NavMode, nav: Markup, body: Markup) -> Markup {
    html! { // TODO: @match mode for the skeleton, (nav) spliced in both
    }
}
```

## Hints

- Build nav outside layout and pass it in — layout shouldn't know how nav is made.
- body class like "nav-side"/"nav-top" lets one stylesheet serve both skeletons.
- @match on the enum keeps the two skeletons visually separate in source.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


