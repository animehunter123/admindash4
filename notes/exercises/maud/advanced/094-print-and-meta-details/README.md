
# 094 — Meta, Media, and the Small Print

## Concept

The details that separate toys from tools: Open-Graph-ish meta tags, a print stylesheet link with media attribute, and theme-color meta — all just careful attributes in the head.

## Task

Extend your document() component with optional social/preview meta (og:title, og:description from the same title/description params — single source), a <link rel="stylesheet" media="print"> for print rules, and meta name="theme-color" whose value comes from a site-theme parameter. Empty description suppresses og:description too.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
fn document2(title: &str, description: &str, theme_colour: &str, body: Markup) -> Markup {
    html! { // TODO: head with og meta + print link + theme-color
    }
}
```

## Hints

- og tags use property= not name= — a classic slip; write it correctly and note the difference.
- Single-sourcing: og:title content=(title) — the same splice as <title>, so they can never disagree.
- media="print" on the link is an ordinary attribute — maud doesn't special-case it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


