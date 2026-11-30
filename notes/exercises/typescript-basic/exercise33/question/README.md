# Exercise 33 — Control flow: if, for, and match-like switches

**Track B · 33**

## Goal

Decisions: who may edit, what a role may see. Get the
default wrong and the dashboard is either locked or wide open.

## Your task

- Write `canEdit(role)` (admin + editor only).
- Loop over admin/editor/user/guest and print each result; decide what `guest` does and comment why.

## Run it

```bash
node main.js
```

## Check you got it right

`node main.js` prints `admin: canEdit=true`, `editor: canEdit=true`, `user: canEdit=false`, `guest: canEdit=false`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
