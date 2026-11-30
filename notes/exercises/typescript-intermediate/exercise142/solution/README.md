# Exercise 142 — Keyboard shortcuts II: a command palette (solution)

**Track B · 142**

## How it works

The palette is a hidden div plus a keydown listener on `document`. The `/` handler checks `document.activeElement` is not an input — hijacking typing is the bug exercise 47 warned about. Filtering is the same substring filter as exercise 39, applied to command names. Enter runs the first visible command; the palette is just a list, and 'running' a command here means calling its function.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
