
# 085 — Mini-Project: Theme Switcher

## Concept

A Record keyed by a literal union guarantees a style entry for every theme.

## Task

Build a theme switcher with no missing entries: define a Theme literal union, a Record from Theme to a style object with background and text colors, and a function applying a theme's styles to the page body.

## Starter

```typescript
// TODO: define Theme and the styles Record
// TODO: write applyTheme(theme)
let active;
```

## Hints

- Keying the Record by the union forces an entry for every theme.
- document.body.style accepts string color values directly.
- A missing theme entry becomes a compile error — that is the point.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


