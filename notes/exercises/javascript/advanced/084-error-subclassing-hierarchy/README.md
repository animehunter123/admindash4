
# 084 — Error Subclassing Hierarchy

## Concept

Extending Error (with correct name and prototype handling) creates typed errors catchable by class.

## Task

Create an AppError base class and ValidationError / NetworkError subclasses carrying extra fields (field name; status code). Throw each from small validators, catch selectively with instanceof, and verify .name, .stack and instanceof Error all behave.

## Starter

```javascript
class AppError extends Error {
  // TODO: constructor(message) setting this.name = new.target.name
}
// TODO: ValidationError(field), NetworkError(status) subclasses
// TODO: throw/catch demo with instanceof branching
```

## Hints

- Setting name from new.target.name gives each subclass its own name without repetition.
- Pass message to super(message) first — Error's constructor owns message and stack.
- instanceof works through the chain: a ValidationError is also an AppError and an Error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


