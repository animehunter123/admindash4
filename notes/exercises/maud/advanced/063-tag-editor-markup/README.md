
# 063 — Tag Editor Markup

## Concept

A tag editor is a list of small forms: rename (text input + save), delete (POST button with confirm data), and an add form — each tag row self-contained.

## Task

Render tag_editor(tags: &[(String, usize)]) (name + usage count): each row shows the tag, its count ('used on N items'), an inline rename form posting to /tags/rename with a hidden old-name field, and a delete form. Tags with count 0 get a 'unused' muted style. End with an add-tag form.

## Starter

```rust
use maud::{html, Markup};
fn tag_editor(tags: &[(String, usize)]) -> Markup {
    html! { // TODO: ul.tag-editor { @for rows } + add form
    }
}
```

## Hints

- Hidden field carries the ORIGINAL name: input type="hidden" name="old" value=(name).
- The visible input's value is the tag name — escaped splice, tags can contain quotes.
- Two forms per row is fine HTML as long as they're not nested inside each other.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


