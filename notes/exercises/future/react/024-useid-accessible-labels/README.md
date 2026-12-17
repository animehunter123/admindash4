
# 024 — useId: Labels Without Collisions

## Concept

useId generates a unique, stable id per component instance, safe for htmlFor/aria attributes (not for list keys).

## Task

Build a reusable LabelledInput component using useId so two instances on one page each label their own input correctly — clicking either label must focus only its own input.

## Starter

```jsx
function LabelledInput({ label }) {
  const id = useId();
  // TODO: <label htmlFor={id}> and <input id={id}>
  return <div />;
}
```

## Hints

- One useId per component instance; call it unconditionally at the top.
- Pair htmlFor on the label with id on the input.
- Never use useId for list keys — ids must be stable per DATA, keys per item.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


