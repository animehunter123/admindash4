
# 045 — Users in a Grid

## Concept

Table rows from structs splice one field per td, in column order.

## Task

Given &[User] with name, role, and active fields, render a table whose third column says Yes or No based on active — the admin user list in embryo.

## Starter

```rust
use maud::{html, Markup};
struct User { name: String, role: String, active: bool }
fn user_table(users: &[User]) -> Markup {
    // TODO: rows with @if inside the third td
}
```

## Hints

- Decide the Yes/No text with a small @if/@else inside the td.
- Keep column order in the row identical to the header order.
- Give the table a class so CSS can stripe it later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


