# Exercise 24 — htmx: delete with a confirm

**Track A · 24**

## Goal

A delete button that asks first and updates the list without
a reload — the pattern behind every delete in Manage.

## Your task

- Add a delete button per row (`hx-post="/delete/<id>"`, `hx-confirm`).
- Implement `POST /delete/{id}` returning the updated list fragment.

## Run it

```bash
cargo run
```

## Check you got it right

Open `http://127.0.0.1:3016/`, delete a row — the confirm appears, then the row is gone without a reload.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
