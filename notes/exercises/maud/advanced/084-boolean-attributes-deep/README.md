
# 084 — Boolean Attributes, Honestly

## Concept

Maud's [attr] / [attr == cond] toggles cover HTML's boolean attributes (disabled, required, readonly, multiple, autofocus, selected, checked, open) — presence means true, absence means false, never attr="false".

## Task

Build a form-field showcase hitting six boolean attributes correctly in one form: a required text input, a readonly prefilled input, a disabled submit until terms are checked (a [disabled] toggle on a bool param), a multiple select, an autofocus search input, and an open details. Add a test asserting the string 'disabled="false"' appears NOWHERE.

## Starter

```rust
use maud::{html, Markup};
fn showcase(terms_ok: bool) -> Markup {
    html! { // TODO: form with all six boolean-attribute cases
    }
}
```

## Hints

- [disabled == !terms_ok] — note the negation lives in the toggle expression.
- required and readonly can be written as bare [required] toggles with no condition when unconditional... check maud's syntax for always-on toggles.
- grep-your-output tests (asserting a bad string is absent) are a legitimate template test style.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


