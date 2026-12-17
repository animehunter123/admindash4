
# 097 — Project: Pocket Calculator Logic

## Concept

A small project combining a state object, a switch on an operator, and careful input parsing.

## Task

Build the logic for a four-function calculator: two number inputs, an operator select (+ - * /), and a result line. Guard division by zero and non-numeric input with clear messages instead of NaN.

## Starter

```javascript
function calculate(a, op, b) {
  // TODO: switch on op, return the result
  // TODO: division by zero returns a message, not Infinity
}
// TODO: wire inputs: parse with Number(), validate, display
```

## Hints

- Validate inputs before calculating: Number('') is 0 and Number('abc') is NaN — treat both deliberately.
- A switch on the operator string keeps the four cases tidy.
- Return either a number or an error string, and let the display code handle both.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


