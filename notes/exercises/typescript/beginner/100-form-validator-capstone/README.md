
# 100 — Capstone: Typed Form Validator

## Concept

A capstone combining Validator types, DOM input typing, event handling, and per-field error reporting.

## Task

Finish the course with a working typed form validator: read name and email inputs with typed selects, run validators on submit with a typed event, and write each field's first error (or a success message) into a typed status element.

## Starter

```typescript
// TODO: wire typed selects, validators, and a submit handler
const form = document.querySelector('#signup-form');
const status = document.querySelector('#form-status');
```

## Hints

- The submit event has its own type, and preventDefault stops the page reload.
- Reuse the Validator type from the skeleton exercise — null means valid.
- Guard every element lookup; a missing element is a setup bug to surface, not crash on.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


