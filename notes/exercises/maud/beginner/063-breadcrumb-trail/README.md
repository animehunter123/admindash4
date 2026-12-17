
# 063 — Breadcrumbs Back Home

## Concept

A breadcrumb is an ordered list of links ending in plain text for the current page.

## Task

Given Vec<String> crumbs, render all but the last as links to # and the last as a plain span — Hansel's trail, but the birds left it alone.

## Starter

```rust
use maud::{html, Markup};
fn crumbs(trail: &[String]) -> Markup {
    // TODO: split last from rest; loop rest as links
}
```

## Hints

- Slice helpers like split_last() separate the final crumb.
- Loop the leading crumbs as anchors, render the final one differently.
- Guard the empty-trail case so nothing panics.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


