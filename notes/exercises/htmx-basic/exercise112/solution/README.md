# Exercise 112 — htmx + Maud: the shared fragment rule (solution)

**Track A · 112**

## How it works

Two renderers for one list is a bug waiting to happen: the page shows one order, the fragment another, and the user reports 'it works after refresh'. One function — `board(posts)` — is the fix: the page handler wraps it in a shell, the fragment handler returns it bare, and the add handler returns it after mutating. Three routes, one truth. admindash4's board, widgets, and search all follow this rule.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
