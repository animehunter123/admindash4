
# 063 — Spread the Copycat

## Concept

The spread syntax copies arrays and objects shallowly into new ones.

## Task

A shopping list array and a settings object both need safe copies you can edit. Copy each with spread, add one item/setting to each copy, and prove the originals did not change by logging them.

## Starter

```javascript
const list = ['milk', 'eggs'];
const settings = { sound: true, music: false };
// TODO: copy list, push 'bread' onto the copy only
// TODO: copy settings, flip music on the copy only
```

## Hints

- Spread inside [ ] makes a new array; inside { } makes a new object.
- Adding while you spread works too: [...list, 'bread'].
- Shallow means nested objects are still shared — note it, don't fix it yet.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


