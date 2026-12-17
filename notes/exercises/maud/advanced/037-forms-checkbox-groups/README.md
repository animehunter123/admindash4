
# 037 — Checkbox Groups from a Set

## Concept

Multi-select state lives in a set (HashSet<&str>/Vec<bool> in the model); each checkbox's [checked] toggle reads membership for its value.

## Task

Render a tag-picker: all available tags as labeled checkboxes named 'tags', checked when the tag is in the post's current tag set. Include a hidden note that unchecked boxes submit NOTHING (so the server treats absence as removal) as an HTML comment in the markup.

## Starter

```rust
use maud::{html, Markup};
use std::collections::HashSet;
fn tag_picker(all: &[String], current: &HashSet<String>) -> Markup {
    html! { // TODO: @for tag in all { label { input type="checkbox" [checked] } }
    }
}
```

## Hints

- [checked == current.contains(tag)] — or @let checked = ... per iteration for clarity.
- Wrap input + text in a <label> so the text is clickable and accessible.
- Maud renders boolean-ish toggles by including/omitting the attribute — no checked="false" strings.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


