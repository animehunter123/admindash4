
# 034 — PreEscaped, Composed Responsibly

## Concept

Safe raw markup is usually BUILT by maud itself: render sub-markup with html!, then splice the Markup — PreEscaped(String) is reserved for constants and sanitizer output.

## Task

Build a notice banner that combines a trusted inline SVG icon constant, an escaped user message, and a maud-built 'details' link, all in one component — using PreEscaped exactly once (for the icon constant) and Markup splices everywhere else. Add a test asserting a <script> in the message comes out escaped while the icon survives intact.

## Starter

```rust
use maud::{html, Markup, PreEscaped};
const ICON: &str = "<svg aria-hidden='true'><path d='M0 0'/></svg>";
fn banner(message: &str, details_href: &str) -> Markup {
    html! { // TODO: PreEscaped(ICON), escaped message, built link
    }
}
```

## Hints

- Markup values splice raw because maud knows it built them safely — that's the trust chain.
- The message goes in as (message) — plain &str splice, escaped by default.
- Your test can assert on banner(...).into_string() with .contains().

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


