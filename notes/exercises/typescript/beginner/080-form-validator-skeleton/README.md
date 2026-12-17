
# 080 — Form Validator Skeleton

## Concept

Typing a validator as a function from string input to an error string or null.

## Task

A login form needs reusable field checks. Define a Validator function type returning an error message or null, then write a required-field validator and a minimum-length validator matching it.

## Starter

```typescript
// TODO: define the Validator type
// TODO: write isRequired and minLength(3) validators
let emailError;
```

## Hints

- null meaning 'no error' is the convention to encode in the return union.
- A factory like minLength returns a Validator rather than being one.
- Both validators must be interchangeable wherever Validator is expected.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


