
# 082 — Render for Optional and Wrapped Values

## Concept

Render can be implemented for wrapper types to encode display policy once: e.g. a MaybeDate(Option<Date-ish>) that renders '—' when absent instead of every template branching.

## Task

Build MaybeText(Option<String>) whose Render prints the escaped text or a muted em dash span when None, and use it across a details table (added date, last edited, owner) so no @if appears in the table at all. Contrast in a comment with handling the Option in each template.

## Starter

```rust
use maud::{Render};
struct MaybeText(Option<String>);
impl Render for MaybeText {
    fn render_to(&self, buffer: &mut String) { todo!() } // TODO: Some -> escaped text; None -> span.muted "—"
}
```

## Hints

- Escaping inside Render is YOUR job: push the text through maud's escape path by rendering a small html! into the buffer, or escape manually — investigate which the crate offers.
- A span inside render_to is fine: build it with html!{}.render_to(buffer) or render().into_string() pushed on.
- Policy-in-type means a design change (dash -> 'not set') touches one impl, not nine templates.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


