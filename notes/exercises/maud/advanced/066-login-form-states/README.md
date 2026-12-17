
# 066 — Login Forms in All Weathers

## Concept

Auth forms have states: fresh, error (bad credentials — one generic message, never saying which field), and locked/notice; the markup differs mainly in the alert region and autofocus target.

## Task

Build login_form(error: Option<&str>, notice: Option<&str>, username_prefill: &str): error renders a role="alert" banner with a generic 'Invalid username or password', notice renders a calm info banner, username is prefilled (escaped) and password is NEVER prefilled, and autofocus lands on username normally but on password when a username is prefilled.

## Starter

```rust
use maud::{html, Markup};
fn login_form(error: Option<&str>, notice: Option<&str>, prefill: &str) -> Markup {
    html! { // TODO: form method="post" with conditional banners + fields
    }
}
```

## Hints

- role="alert" makes screen readers announce the error on render.
- Autofocus toggle: [autofocus] attribute toggles on the two inputs with opposite conditions.
- Generic error copy is a security feature — your test should assert it does NOT contain 'password incorrect'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


