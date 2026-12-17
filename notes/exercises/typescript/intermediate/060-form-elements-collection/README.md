
# 060 — The Form's Named Guests

## Concept

HTMLFormControlsCollection and named form element access.

## Task

Write readLoginForm(form: HTMLFormElement) pulling the username field out of form.elements, narrowing it to HTMLInputElement before reading value — the collection hands you Elements, and Elements keep secrets.

## Starter

```typescript
// TODO: readLoginForm(form): string
// const field = form.elements.namedItem('username')
```

## Hints

- namedItem returns Element | RadioNodeList | null — two narrowings await you.
- An instanceof HTMLInputElement check narrows cleanly.
- RadioNodeList is the surprise guest: same-named radio groups collapse into it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


