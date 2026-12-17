
# 031 — Loops Within Loops

## Concept

Nested @for loops render two-level data (sections containing items) directly; the inner loop borrows from the outer loop's current item.

## Task

Render a help page from Vec<Section> where each Section has a title and Vec<Question>: sections as <section> blocks with <h2>, questions as a definition list inside. Give the whole page an empty state when there are no sections at all.

## Starter

```rust
use maud::{html, Markup};
struct Question { q: String, a: String }
struct Section { title: String, items: Vec<Question> }
fn help_page(sections: &[Section]) -> Markup {
    html! { // TODO: outer @for + inner @for over &section.items
    }
}
```

## Hints

- The inner loop iterates &section.items — borrow from the outer binding, don't re-find the section.
- @if sections.is_empty() before the loops handles the page-level empty state.
- dl/dt/dd suit Q&A pairs semantically; reach for them over div soup.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


