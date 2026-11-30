# Exercise 47 — Keyboard shortcuts on a page (solution)

**Track B · 47**

## How it works

Two rules. First, check what the user is doing: if the
event target is an input or textarea, let the keystroke through
— hijacking `n` while someone types a note is the classic bug.
Second, `preventDefault()` on `/` stops the character landing
in the freshly-focused input. admindash4's `app.ts` adds two
more rules on top: keys are case-sensitive (`G` is Shift+G),
and page-local keys win on their own page (CopyPasta's `c`/`n`/`d`).

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
