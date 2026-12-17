
# 035 — Forms That Remember

## Concept

After a failed submit, forms re-render with the user's input back in value= attributes and textareas so nothing is lost — every value spliced escaped.

## Task

Build an edit-bookmark form that takes an existing draft (title, href, tags as one comma string) plus an optional error message, and renders inputs pre-filled from the draft. A draft title containing a double quote must not break the value attribute — prove it in a test.

## Starter

```rust
use maud::{html, Markup};
struct Draft { title: String, href: String, tags: String }
fn edit_form(d: &Draft, error: Option<&str>) -> Markup {
    html! { // TODO: form with value=(d.title) etc + optional error banner
    }
}
```

## Hints

- value=(d.title) — maud escapes quotes inside attribute splices for you.
- Textarea content goes between the tags, not in a value attribute.
- @if let Some(e) = error renders the banner only when there is one.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


