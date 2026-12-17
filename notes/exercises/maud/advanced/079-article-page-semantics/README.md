
# 079 — Article Pages, Semantically

## Concept

Long-form content uses article/header/time/address semantics: <time datetime> carries a machine date beside the human one, headings form a single outline.

## Task

Render a changelog/release article: header with h1 title + <time datetime="2026-12-02">December 2, 2026</time>, sections from Vec<(heading, paragraphs)> with h2s, and a footer with the author. The datetime attribute and display text come from two fields so they can't drift — pass both in a struct.

## Starter

```rust
use maud::{html, Markup};
struct Release { title: String, iso: String, human: String, author: String, sections: Vec<(String, Vec<String>)> }
fn release_page(r: &Release) -> Markup { todo!() }
```

## Hints

- time datetime=(r.iso) { (r.human) } — attribute machine form, content human form.
- Nested loops: sections outer, paragraphs inner — you know this dance now.
- One h1 per page; section headings are h2 even when there are many sections.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


