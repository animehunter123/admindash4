
# 057 — Join the Chant

## Concept

Array.prototype.join() turns an array into one string with a separator you choose.

## Task

A crowd chant is stored as an array of words. Join it with spaces for a banner, with '-' for a URL slug, and with no separator at all just to see the mess. Then rebuild the slug version in lowercase.

## Starter

```javascript
const chant = ['We', 'Love', 'JavaScript'];
// TODO: join with spaces
// TODO: join with '-' and lowercase it
// TODO: join with ''
```

## Hints

- join() with no argument uses commas — pass the separator explicitly.
- Chain toLowerCase() onto the joined string, not onto the array.
- join returns a string, so array methods stop working after it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


