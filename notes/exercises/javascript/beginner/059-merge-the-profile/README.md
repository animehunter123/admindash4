
# 059 — Merge the Profile

## Concept

Object.assign() and object spread merge properties, with later sources winning on conflicts.

## Task

A user profile is split across defaults, account, and preferences objects. Merge them into one profile where preferences beat account and account beats defaults — without mutating any of the three originals.

## Starter

```javascript
const defaults = { theme: 'light', lang: 'en', ads: true };
const account = { name: 'Figa', lang: 'de' };
const prefs = { theme: 'dark' };
// TODO: merge into one new object, prefs winning
```

## Hints

- Spread the objects into a fresh { } in order from weakest to strongest.
- Object.assign({}, a, b) does the same — the empty object is the safe target.
- Check the result: theme should be 'dark' and name should survive.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


