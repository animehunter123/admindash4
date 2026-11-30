# Exercise 126 — Dialog: the `<dialog>` element

**Track B · 126**

## Goal

The browser ships a modal: `<dialog>` with `showModal()` gives you focus trapping and a backdrop for free.

## Your task

- A button opens a `<dialog>` with `showModal()`; a Close button inside calls `close()`.
- Style the `::backdrop` dim, and log when the dialog closes.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — Open shows a centred dialog with a dim backdrop; Close (or Escape) dismisses it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
