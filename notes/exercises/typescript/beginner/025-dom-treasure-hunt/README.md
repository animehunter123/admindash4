
# 025 — DOM Treasure Hunt

## Concept

querySelector with a generic type argument returns a specific element type or null.

## Task

A page hides a status paragraph and a save button. Select each with querySelector using the correct generic element types, and guard both against null before touching them.

## Starter

```typescript
// TODO: select with typed querySelector calls
const statusEl = document.querySelector('#status');
const saveBtn = document.querySelector('#save');
// TODO: null-guard both, then set textContent and disabled
```

## Hints

- The generic goes in angle brackets between querySelector and its parentheses.
- Paragraphs and buttons have different built-in element interfaces.
- The result is always possibly null — strict mode insists you check.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


