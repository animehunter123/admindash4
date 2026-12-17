
# Maud 016 - Forms in Maud

> Track: Maud · Exercise 16 of 25 · Hints only - no solutions.

## Concept

Server-rendered forms are pure maud: form method/action, named inputs, selected options, textareas with existing values (escaped!), and hidden fields for ids. Values come from your data structs.

## Task

Render an edit form for a bookmark: POST to /admin/nodes/{id} (id spliced into action), title input with current value, url input, a textarea for notes, a select for scope with the current scope selected, and a Save button.

## Starter snippet

```rust
use maud::{html, Markup};
fn edit_form(id: u64, title: &str, url: &str, notes: &str, scope: &str) -> Markup { html!{ /* TODO */ } }
```

## Hints

- Selected option: use the conditional-attribute pattern from exercise 005.
- Textarea content goes between tags, escaped - not in a value attribute.

## Check yourself

Form posts to the right URL with all current values prefilled and escaped.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


