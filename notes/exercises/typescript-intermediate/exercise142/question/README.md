# Exercise 142 — Keyboard shortcuts II: a command palette

**Track B · 142**

## Goal

A command palette is a search box for actions: `/` opens it, typing filters the commands, Enter runs one. The dashboard's shortcuts, generalised.

## Your task

- Press `/` anywhere to open the palette (but not while typing in an input).
- Type to filter the command list; Enter runs the first match (it logs its name); Esc closes.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — press `/`, type `bo`, Enter, and the log shows `ran: open board`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
