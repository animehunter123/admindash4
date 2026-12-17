
# 076 — Walk the DOM Tree

## Concept

parentElement, children, firstElementChild and nextElementSibling navigate between related nodes.

## Task

Starting from a single highlighted <li> in a list, highlight its parent list with a border, color its next sibling, and report how many children the list has — all by walking relationships, no extra selectors for the relatives.

## Starter

```javascript
const start = document.querySelector('li.active');
// TODO: style start.parentElement
// TODO: style start.nextElementSibling
// TODO: log the parent's children count
```

## Hints

- parentElement climbs one level; children is a live collection of element children only.
- nextElementSibling skips text nodes, unlike nextSibling.
- Guard the sibling step: the last item has no next sibling and will be null.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


