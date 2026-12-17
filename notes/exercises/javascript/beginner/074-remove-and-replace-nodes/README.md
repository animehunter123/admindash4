
# 074 — Remove and Replace Nodes

## Concept

element.remove() deletes a node, and replaceWith() swaps a node for another in place.

## Task

A notice board page has an outdated #old-notice paragraph and three .ad divs. Remove all the ads, and replace the old notice with a freshly built paragraph announcing the new opening hours.

## Starter

```javascript
const oldNotice = document.querySelector('#old-notice');
const ads = document.querySelectorAll('.ad');
// TODO: remove every ad
// TODO: build a new paragraph and replaceWith it
```

## Hints

- You can call remove() on each element of a NodeList with forEach.
- Build the replacement fully (text included) before swapping it in.
- After replaceWith, the old variable still points at the detached node — it is just off the page.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


