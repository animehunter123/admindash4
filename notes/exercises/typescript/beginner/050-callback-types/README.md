
# 050 — Callback Types

## Concept

Function types describe a callback's parameter and return types.

## Task

A button factory accepts a callback that receives a label and returns a boolean for whether to enable it. Declare the callback as a named function type and write a function that uses it.

## Starter

```typescript
// TODO: declare the ShouldEnable function type
type ShouldEnable = (label: string) => boolean;
// TODO: write makeButton(label, shouldEnable) using it
```

## Hints

- A function type writes parameters in parentheses, an arrow, then the return type.
- A variable of that type can only hold functions matching the shape.
- Inline function types in parameters work too, but a named type reads better.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


