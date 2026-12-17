
# 095 — Project: Counter App

## Concept

A small project combining state, DOM updates and multiple event listeners.

## Task

Build a counter page: a big number, + and - buttons, and a Reset button. The number turns red when negative and green above 10, and the count survives reload via localStorage.

## Starter

```javascript
<!-- <p id="count">0</p> buttons #inc #dec #reset -->
let count = 0; // TODO: load from localStorage instead
// TODO: one render() that updates text, colour and storage
// TODO: wire the three buttons
```

## Hints

- Keep one render() function as the single place that touches the DOM.
- Buttons should only change the variable, then call render().
- Color is a class or style change inside render(), driven by the current value.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


