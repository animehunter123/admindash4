
# 036 — Selects Built from Data

## Concept

A <select> is a @for over options with the current value's option carrying [selected] — data-driven, with values and labels kept distinct.

## Task

Render a 'move bookmark to folder' select from a Vec<(id, title)> of folders, with the bookmark's current folder preselected and a disabled placeholder option 'Choose a folder…' when nothing is selected yet. Indent nested folders' labels with a depth prefix passed in the data.

## Starter

```rust
use maud::{html, Markup};
fn folder_select(folders: &[(u64, String)], current: Option<u64>) -> Markup {
    html! { // TODO: select name="parent" { placeholder + @for options with [selected] }
    }
}
```

## Hints

- option value=(id) [selected] — the toggle syntax is [selected == (current == Some(id))] or compute a bool first with @let.
- The placeholder needs value="" and [disabled] when a real selection exists... or always? Decide and document.
- Option labels splice escaped — folder titles are user data.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


