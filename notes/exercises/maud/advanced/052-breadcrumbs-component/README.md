
# 052 — Breadcrumbs from Segments

## Concept

A breadcrumb component takes Vec<(label, Option<href>)>: all but the last are links, the last is aria-current plain text, separated by aria-hidden separators.

## Task

Render breadcrumbs for a tree path like Bookmarks / Dev / Rust / Docs where the final crumb is the current page (no link, aria-current="page"), separators are <span aria-hidden="true">/</span>, and the whole thing is a nav aria-label="Breadcrumb" containing an <ol>. Empty trail renders nothing at all.

## Starter

```rust
use maud::{html, Markup};
fn breadcrumbs(trail: &[(String, Option<String>)]) -> Markup {
    html! { // TODO: @if !trail.is_empty() { nav { ol { @for ... } } }
    }
}
```

## Hints

- Peel the last item off (trail.split_last()) to render it differently from the links.
- Separators belong inside the <li> flow but hidden from AT — aria-hidden does that.
- Each crumb label splices escaped: they're folder titles, i.e. user data.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


