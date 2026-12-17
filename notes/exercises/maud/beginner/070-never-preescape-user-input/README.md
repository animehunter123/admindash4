
# 070 — Spot the Vulnerability

## Concept

PreEscaped on user input disables escaping and creates an XSS hole.

## Task

Write a comment renderer the safe way: splice the comment normally, then in a test feed it a script tag and assert the output is escaped — and leave a comment in code explaining why PreEscaped was refused.

## Starter

```rust
use maud::{html, Markup};
fn comment(text: &str) -> Markup {
    // TODO: safe splice only; add a // comment why not PreEscaped
}
```

## Hints

- The fix is doing less: a plain (text) splice.
- Your test is the proof — look for &lt;script&gt; in the output.
- Code comments documenting a refused pattern help future editors.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


