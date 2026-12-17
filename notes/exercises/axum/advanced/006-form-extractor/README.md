
# Axum 006 - Form Extractor

> Track: Axum · Exercise 6 of 25 · Hints only - no solutions.

## Concept

Form<T> parses application/x-www-form-urlencoded bodies - HTML form posts. admindash4's Manage saves post forms; the handler receives a deserialized struct. Browser FormData quirks mean the server should stay forgiving about missing optional fields.

## Task

Define struct SavePrefs { navbar_left: Option<String>, page_size: Option<usize> } (checkbox-style: present = on), a POST /prefs Form handler echoing what arrived, and test it with curl -d or a tiny form.

## Starter snippet

```rust
use axum::Form;
use serde::Deserialize;
#[derive(Deserialize, Debug)]
struct SavePrefs { /* TODO */ }
// TODO: POST handler
```

## Hints

- Checkbox inputs send a value only when checked - hence Option.
- Form requires the right Content-Type; curl -d sends it by default.

## Check yourself

Posting with and without the checkbox both parse and echo correctly.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


