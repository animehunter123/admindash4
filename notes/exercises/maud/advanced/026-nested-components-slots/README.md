
# 026 — Components All the Way Down

## Concept

A component can take several Markup parameters (header, body, footer) and splice each into its own region — maud's answer to slots.

## Task

Build a panel(header: Markup, body: Markup, footer: Markup) component and compose a settings page from three panels, each filled by smaller components (a toggle row, a text field row, a danger-zone button). No panel may know what its regions contain.

## Starter

```rust
use maud::{html, Markup};
fn panel(header: Markup, body: Markup, footer: Markup) -> Markup {
    html! { // TODO: section.panel with header/body/footer regions
    }
}
```

## Hints

- Splice each Markup parameter with (header) exactly where its region belongs.
- Callers build region content with html! { ... } inline at the call site.
- If a region is often empty, an Option<Markup> variant is the next step — note it in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


