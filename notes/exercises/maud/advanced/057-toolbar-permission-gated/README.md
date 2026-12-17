
# 057 — Toolbars That Respect Permissions

## Concept

Toolbars compose search forms, filters, and action buttons, with whole groups included or omitted by permission flags — absence, not disabled buttons, for things users may never do.

## Task

Build a board toolbar: a search form (GET, current query prefilled), a scope label chip, a 'New post' button shown only when logged in, and an 'Export .xlsx' link shown only to managers. Four flag combinations get tests pinning which controls appear.

## Starter

```rust
use maud::{html, Markup};
struct Perms { logged_in: bool, manager: bool }
fn toolbar(q: &str, scope: &str, p: &Perms) -> Markup {
    html! { // TODO: search form + chip + @if p.logged_in / @if p.manager blocks
    }
}
```

## Hints

- The query value goes in value=(q) — escaped, since q is attacker-controlled.
- Permission-hidden means NOT in the HTML at all; a test should assert the string is absent.
- Group related controls in divs with classes so CSS can lay the toolbar out without template changes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


