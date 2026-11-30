# Exercise 89 — Maud forms: render what the user typed

**Track A · 89**

## Goal

A form rendered by the server can arrive pre-filled — and after a failed submit, it can come back with the user's input still in it.

## Your task

- Render a form at GET `/` with `name` and `colour` inputs and a submit button posting to `/save`.
- POST `/save` re-renders the same form with the submitted values filled in, plus `"saved: <name>"`.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -X POST -d 'name=Lock&colour=blue' http://127.0.0.1:3040/save` shows the form with `value="Lock"` and `saved: Lock`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
