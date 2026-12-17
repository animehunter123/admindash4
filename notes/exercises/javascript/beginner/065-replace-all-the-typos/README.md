
# 065 — Replace All the Typos

## Concept

replace() changes the first match; replaceAll() changes every match (or use a global regex).

## Task

A sign painter typed 'teh' three times in one slogan. Fix only the first with replace() to see the difference, then fix them all with replaceAll(), and finally swap every space for an underscore for the stencil version.

## Starter

```javascript
const slogan = 'teh best teh coffee on teh street';
// TODO: replace first 'teh'
// TODO: replaceAll 'teh'
// TODO: replaceAll spaces with '_'
```

## Hints

- Both methods return a new string; the original never changes.
- replaceAll with a string pattern needs no regex flags.
- Log all three versions side by side to see exactly what each call did.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


