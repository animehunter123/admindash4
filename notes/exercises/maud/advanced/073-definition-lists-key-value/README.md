
# 073 — Definition Lists for Details Pages

## Concept

<dl> with <dt>/<dd> pairs is the semantic home for key-value data (metadata, specs, record details) — a component over (label, value) pairs beats table abuse.

## Task

Build details_list(pairs: &[(String, String)]) rendering a dl where values that look like URLs (start with http) become links, values that are empty render as a muted '—', and everything else is plain text. Then use it for a bookmark details view (Title, URL, Tags, Added).

## Starter

```rust
use maud::{html, Markup};
fn details_list(pairs: &[(String, String)]) -> Markup {
    html! { // TODO: dl { @for (k, v) { dt { (k) } dd { @if ... } } }
    }
}
```

## Hints

- The link branch: @if v.starts_with("http") { a href=(v) { (v) } }.
- Empty check before the URL check — order your @if/@else if chain deliberately.
- Labels and values are both data: escape both (labels come from user-named fields in real apps).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


