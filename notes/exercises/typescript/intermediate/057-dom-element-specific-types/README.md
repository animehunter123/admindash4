
# 057 — Every Element Has a Surname

## Concept

Element-specific DOM interfaces: HTMLInputElement, HTMLButtonElement, HTMLFormElement.

## Task

Write wireSearch(input: HTMLInputElement, button: HTMLButtonElement, form: HTMLFormElement) reading input.value, toggling button.disabled, and calling form.requestSubmit() — each property existing only because the surname is right.

## Starter

```typescript
// TODO: wireSearch(input, button, form) with element-specific types
// read .value, set .disabled, call requestSubmit()
```

## Hints

- Plain HTMLElement has no value or disabled — that absence is the lesson.
- getElementById returns HTMLElement | null; narrow or cast to the specific type once.
- requestSubmit differs from submit(): it fires the submit event and validation.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


