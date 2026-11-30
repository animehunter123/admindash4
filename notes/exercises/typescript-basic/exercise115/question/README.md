# Exercise 115 — Union types and type guards

**Track B · 115**

## Goal

A value is not always one type. A union says which types it can be, and a guard narrows it down.

## Your task

- Write `type PanelId = string | number` and a function `show(id: PanelId)` that prints `"panel 3"` for a number and `"panel board"` for a string.
- Use a `typeof` guard inside `show` — no `as` casts.

## Run it

```bash
node main.js
```

## Check you got it right

`node main.js` prints `panel 3` and `panel board`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
