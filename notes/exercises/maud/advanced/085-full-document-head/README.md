
# 085 — The Whole Document, Head Included

## Concept

A complete document template owns DOCTYPE, lang, meta charset/viewport, an escaped <title>, and asset links — get the head wrong and everything downstream suffers.

## Task

Write document(title, description, body) producing a full page: meta charset first in head, viewport meta, <title> with the page title + ' · admindash' suffix (title escaped — page titles contain user data), a meta description (attribute-escaped, omitted when empty), and stylesheet link. Test that a title with '<' renders '&lt;' inside <title>.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
fn document(title: &str, description: &str, body: Markup) -> Markup {
    html! { (DOCTYPE) html lang="en" { head { // TODO: metas, title, link
    } body { (body) } } }
}
```

## Hints

- meta is a void element — no braces, just attributes and a semicolon/space separation.
- Charset meta must appear within the first bytes of the document — keep it first in head.
- @if !description.is_empty() guards the description meta.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


