
# 073 — Build Elements from Scratch

## Concept

document.createElement(), textContent and append()/appendChild() build DOM nodes in code.

## Task

Given an array of errands, build a <ul> in code: one <li> per errand with its text, plus a small 'x' button inside each li. Append the finished list to a #app div.

## Starter

```javascript
const errands = ['Post letter', 'Buy milk', 'Water plants'];
const app = document.querySelector('#app');
// TODO: create ul, li and button elements and assemble them
```

## Hints

- Create the parent once, then create children inside the loop and append each.
- Set text with textContent so errand text can never become markup.
- Append the ul to the page once at the end, not on every iteration.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


