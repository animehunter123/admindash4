# Exercise 94 — Maud selects: a dropdown from a list

**Track A · 94**

## Goal

A dropdown is a loop over options with one marked selected. The selected value comes from the data, not from the template.

## Your task

- Render a `<select name="theme">` with options light/dark/auto from a `Vec`.
- Mark the option matching `?theme=` as `selected`.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3045/?theme=dark'` contains `<option value="dark" selected>`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
