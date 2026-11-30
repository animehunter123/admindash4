# Exercise 78 — Forms II: checkboxes and optional fields

**Track A · 78**

## Goal

HTML forms only send what is checked or filled in. Optional fields and defaults are how a handler survives a half-empty form.

## Your task

- Accept a form with `name` (required), `newsletter` (checkbox), and `theme` (optional).
- Answer `"<name>, newsletter: yes/no, theme: <theme or default>"`.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -X POST -d 'name=Lock&newsletter=on' http://127.0.0.1:3029/prefs` prints `Lock, newsletter: yes, theme: default`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
