
# 099 — Capstone: The Login Page

## Concept

Capstone composition: layout, form partial, error list, and a flash message on one page.

## Task

Assemble a complete login page: your layout, an errors list (possibly empty), the login form from exercise 47, and a footer note — every earlier trick reporting for duty.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
fn layout(title: &str, body: Markup) -> Markup { todo!() }
fn login_page(errors: &[String]) -> Markup {
    // TODO: build body from partials, pass to layout
}
```

## Hints

- Build the body Markup first with its own html!, then hand it to layout.
- Empty errors must produce no stray empty ul.
- One contains-test per part verifies the assembly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


