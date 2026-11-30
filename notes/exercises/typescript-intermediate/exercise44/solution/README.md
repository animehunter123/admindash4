# Exercise 44 — Modal dialog (solution)

**Track B · 44**

## How it works

A modal is a hidden `<div>` shown by removing a class.
Three close paths: the button, Escape (`keydown` on
`document`), and the backdrop. The backdrop check matters:
the click listener is on the whole modal, so it must verify
`event.target` is the backdrop, not the box — otherwise every
click inside the dialog would close it. admindash4's modals add
drag-by-title, resize and a dirty-check ('Close without
saving?') on top of this exact skeleton.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
