
# 064 — Settings Pages That Don't Lie

## Concept

Settings forms reflect stored state exactly: toggles render [checked] from the actual bool, selects preselect the stored value, and each section is its own form so saves are scoped.

## Task

Build a site-settings page with three section forms: Appearance (theme select with current preselected), Navigation (navbar position radio group: Left/Top, stored one checked), and Behavior (autosort checkbox + ButtonBoard visibility checkbox, checked from stored bools). Each form posts to its own endpoint with its own Save button.

## Starter

```rust
use maud::{html, Markup};
struct SiteSettings { theme: String, nav_top: bool, autosort: bool, board_visible: bool }
fn settings_page(s: &SiteSettings) -> Markup { todo!() }
```

## Hints

- Radio groups: two inputs sharing name="nav" with [checked] on opposite conditions.
- Reuse your select-from-data and checkbox patterns — this exercise is composition under pressure.
- A checkbox that's off submits nothing; the server treats absence as false — add an HTML comment saying so.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


