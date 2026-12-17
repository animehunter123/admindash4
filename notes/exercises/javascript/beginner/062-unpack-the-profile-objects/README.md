
# 062 — Unpack the Profile (Objects)

## Concept

Object destructuring pulls properties by name, with renaming and defaults.

## Task

From a hero object, pull out name and level, rename the 'hp' property to health as you unpack it, and give a missing 'title' property the default 'Rookie'. Print a character sheet line.

## Starter

```javascript
const hero = { name: 'Ada', level: 5, hp: 42 };
// TODO: destructure name, level, hp as health, title with default
```

## Hints

- Renaming uses a colon: { hp: health }.
- Defaults combine with renaming: { title = 'Rookie' } for a plain name.
- Property order does not matter in object patterns — names do.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


