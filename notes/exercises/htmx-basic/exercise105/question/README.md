# Exercise 105 — htmx edit-in-place: click a row to edit it

**Track A · 105**

## Goal

Click a row and it becomes a form; save and it becomes a row again. Two fragments, one swap each way — this is how admindash4's in-place navbar editing works.

## Your task

- GET `/row/{id}` returns the row; GET `/edit/{id}` returns a form for it (`outerHTML` swap).
- POST `/edit/{id}` saves and returns the updated row.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3056/edit/0` returns a form; POST it and the row comes back with the new text.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
