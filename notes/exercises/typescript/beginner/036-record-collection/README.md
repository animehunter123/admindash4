
# 036 — Record Collection

## Concept

The Record utility type types a dictionary with known keys and a uniform value type.

## Task

A jukebox maps each genre name to its play count. Declare the counts object with a Record type whose keys are strings and values are numbers, then add two genres.

## Starter

```typescript
// TODO: annotate counts with Record
let counts = {};
counts['jazz'] = 12;
counts['rock'] = 30;
```

## Hints

- Record takes two arguments in angle brackets: key type, then value type.
- An empty object literal needs the annotation to be checked on later assignments.
- Record shines when the key set itself is a union of literals.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


