
# 039 — String, &str, Both Fine Here

## Concept

String, &String, &str, and Cow<str> all splice as escaped text.

## Task

Write a function taking one String and one &str and render both in a single p — a duet for two kinds of string.

## Starter

```rust
use maud::{html, Markup};
fn duet(owned: String, borrowed: &str) -> Markup {
    // TODO: splice (owned) and (borrowed)
}
```

## Hints

- Splice the String by reference or value — the template only reads it during rendering.
- The rendered Markup owns its output; inputs need not outlive the call.
- Watch the compiler: splicing moves a value used later will be flagged.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


