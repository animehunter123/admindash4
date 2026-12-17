
# 081 — IntersectionObserver: Infinite Scroll

## Concept

A sentinel element observed at the list end triggers loading the next page as it nears view.

## Task

Build an infinite list: a sentinel div after the items is observed; when it intersects, append the next 20 numbered items (simulated with a short async delay), move the sentinel, and stop cleanly after 5 pages by disconnecting the observer and showing 'End of list'.

## Starter

```javascript
let page = 0;
const sentinel = document.querySelector('#sentinel');
// TODO: observer appends a page when sentinel intersects
// TODO: stop after 5 pages: disconnect + end message
```

## Hints

- Guard re-entry: the sentinel may intersect repeatedly while a page is 'loading' — use a loading flag.
- Appending before the sentinel (insertBefore) keeps the sentinel last.
- Disconnecting at the end is the honest finish; leaving the observer running wastes cycles.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


