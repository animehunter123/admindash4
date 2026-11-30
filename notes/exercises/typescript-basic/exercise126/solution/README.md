# Exercise 126 — Dialog: the `<dialog>` element (solution)

**Track B · 126**

## How it works

`showModal()` opens the dialog in the top layer — above everything else, with focus trapped inside and Escape closing it by default. `::backdrop` styles the dim layer behind it. That is the whole modal, with no z-index fights and no focus management to write. The `close` event fires on dismissal, so the page can react (log it, refresh a list). Custom div modals (exercise 44) still matter for drag and resize — but for a plain confirm, `<dialog>` is the right tool.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
