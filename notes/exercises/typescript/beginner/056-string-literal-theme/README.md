
# 056 — Theme Names, Exactly

## Concept

A string literal union models a closed set of named options like UI themes.

## Task

An app supports exactly three themes. Define a Theme literal union, a variable holding the current theme, and a function that accepts a Theme and returns its CSS class name.

## Starter

```typescript
// TODO: define Theme and type both uses
let currentTheme = 'light';
function themeClass(theme): string { return theme; }
```

## Hints

- Start from the literal union pattern you used for the traffic light.
- Annotating currentTheme stops it widening to plain string.
- A switch over the union can be checked for exhaustiveness later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


