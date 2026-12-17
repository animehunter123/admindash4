
# 088 — Immutable Updates with Sharing

## Concept

Immutable updates copy only the changed path, reusing untouched branches by reference.

## Task

Given nested state { user: { name, prefs: { theme } }, items: [...] }, write updateTheme(state, theme) that returns a new state where only user and prefs are new objects — prove items and other branches are === to the originals, and that a deep-frozen input survives the update attempt unchanged.

## Starter

```javascript
function updateTheme(state, theme) {
  // TODO: spread at each level along the changed path only
}
// TODO: identity checks with === on changed and unchanged branches
```

## Hints

- Spread copies are per-level: you need one spread for state, one for user, one for prefs.
- Untouched branches keep identity automatically if you do not touch them — test it.
- Object.freeze the input first in your test to catch accidental mutation loudly in strict mode.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


