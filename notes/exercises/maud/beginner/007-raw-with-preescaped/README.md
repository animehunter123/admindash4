
# 007 — Handle With Gloves: PreEscaped

## Concept

PreEscaped(String) splices its contents raw, with no escaping.

## Task

Render a trusted constant containing <em>really</em> inside a p using PreEscaped so the emphasis actually appears.

## Starter

```rust
use maud::{html, Markup, PreEscaped};
fn trusted() -> Markup {
    let frag = "<em>really</em>";
    // TODO: splice frag raw
}
```

## Hints

- Wrap the string: PreEscaped(frag.to_string()) then splice it.
- Only do this for markup you wrote or trust completely.
- Compare the output with a plain splice of the same string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


