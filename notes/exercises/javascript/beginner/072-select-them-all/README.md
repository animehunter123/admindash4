
# 072 — Select Them All

## Concept

querySelectorAll() returns a NodeList of every match, which has forEach but not full array methods.

## Task

On a page with several .price elements, select them all, add a 'sale' class to each, and compute the total of their text contents parsed as numbers. Log how many prices you found.

## Starter

```javascript
<!-- prices exist as <span class="price">9</span> etc. -->
const prices = document.querySelectorAll('.price');
// TODO: add 'sale' class to each
// TODO: total their numeric text
```

## Hints

- NodeList has forEach, so you can loop without converting — but map needs a real array.
- Spread or Array.from turns a NodeList into an array when you need array methods.
- textContent gives strings; wrap with Number() before adding.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


