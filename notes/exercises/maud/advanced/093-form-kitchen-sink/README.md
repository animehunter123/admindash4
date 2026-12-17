
# 093 — The Kitchen-Sink Form

## Concept

One form exercising every input type (text, password, email, number, date, color, range, file, radio, checkbox, select, textarea) with correct names, labels, and value wiring is the forms final exam.

## Task

Build a 'create event' form using at least ten input types, each with a label wired by id, sensible name attributes, values from a draft struct where applicable, min/max on the number and range inputs, and accept=".png,.jpg" on the file input. Group related fields in fieldset/legend pairs.

## Starter

```rust
use maud::{html, Markup};
struct EventDraft { title: String, seats: u32, colour: String }
fn event_form(d: &EventDraft) -> Markup {
    html! { // TODO: form with fieldsets; every input labelled
    }
}
```

## Hints

- Void inputs (input type=...) take attributes and no block — keep them one per line for readability.
- fieldset/legend grouping: Time & place, Tickets, Appearance — legend is the group's accessible name.
- A date input's value format is yyyy-mm-dd regardless of display locale — note it in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


