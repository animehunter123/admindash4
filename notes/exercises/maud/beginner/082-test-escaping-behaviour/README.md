
# 082 — Test That the Bad Input Lost

## Concept

A security behavior is testable: assert user input renders escaped.

## Task

Write a test rendering a username of <img src=x onerror=alert(1)> through a profile line and asserting the output has no literal <img and does contain &lt;img.

## Starter

```rust
use maud::{html, Markup};
fn profile(name: &str) -> Markup { html! { p { "User: " (name) } } }
#[test]
fn escapes_evil_name() {
    // TODO: assert !contains("<img") and contains("&lt;")
}
```

## Hints

- Two assertions: absence of the raw tag, presence of the escaped form.
- The input is just a string in the test — no browser needed.
- This test guards the escaping you get for free from splicing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


