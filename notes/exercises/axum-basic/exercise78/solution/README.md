# Exercise 78 — Forms II: checkboxes and optional fields (solution)

**Track A · 78**

## How it works

An unchecked checkbox sends nothing at all — the field is simply absent. `Option<bool>` with `#[serde(default)]` reads that absence as `None` instead of a 400. A checked checkbox sends `newsletter=on`, which serde reads as `Some(true)` for a bool field. `Option<String>` does the same for an empty text input. This is why admindash4's settings forms use optional fields: the browser, not the server, decides what arrives.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
