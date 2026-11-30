# Exercise 47 — Keyboard shortcuts on a page

**Track B · 47**

## Goal

The dashboard lives on its shortcuts (`/`, `n`, `d`). Learn
the two rules that keep them from fighting the user.

## Your task

- `/` focuses search (without typing `/` into it); `n` opens the modal; `Esc` closes it.
- Shortcuts must NOT fire while typing in the search box.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Press `/` — the search is focused, empty. Press `n` — the modal opens. Type `n` inside the search box — no modal.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
