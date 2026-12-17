
# 068 — Quotes Cannot Escape

## Concept

Attribute splices escape quotes, so a value cannot break out of its attribute.

## Task

Render an input whose value is a user string containing a double quote and <b>, and verify in a test that the output contains &quot; and stays one tidy attribute.

## Starter

```rust
use maud::{html, Markup};
fn field(v: &str) -> Markup {
    // TODO: input value=(v)
}
// test with v = "a \" <b>"

```

## Hints

- Attribute escaping is automatic on splices, like text escaping.
- Assert on the rendered string looking for &quot;.
- This is why spliced values are safer than hand-built HTML strings.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


