
# 059 — The Input's Value

## Concept

Selecting an input with the generic querySelector gives direct access to its value property.

## Task

A search box filters a list as you type — later. For now, select the search input with a typed query, read its value into a string, and log its trimmed length, null-guarded.

## Starter

```typescript
// TODO: typed-select #search and read its value safely
let queryText: string = '';
let queryLength = 0;
```

## Hints

- The input element interface is the one exposing value as a string.
- Optional chaining or an if guard handles the null case.
- trim() belongs to string, so it is available once value is read.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


