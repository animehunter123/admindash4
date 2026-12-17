
# Maud 017 - Tables from Data

> Track: Maud · Exercise 17 of 25 · Hints only - no solutions.

## Concept

Tables are loops in two dimensions: header row from column names, body rows from records, cells spliced per field. Add th for header cells.

## Task

Render a users table from &[(String, String, bool)] (name, role, active): thead with Name/Role/Status, tbody rows, status cell showing Active/Inactive via @if, inactive rows getting class dim.

## Starter snippet

```rust
use maud::{html, Markup};
fn users_table(users: &[(String, String, bool)]) -> Markup { html!{ /* TODO */ } }
```

## Hints

- Build the header once, statically - only rows loop.
- Row class conditional reuses exercise 005's toggled class.

## Check yourself

Table renders one row per user with correct status text and dim class.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


