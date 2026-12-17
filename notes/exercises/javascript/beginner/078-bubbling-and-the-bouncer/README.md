
# 078 — Bubbling and the Bouncer

## Concept

Events bubble up through ancestors; stopPropagation() prevents ancestors from receiving an event.

## Task

A card has a Delete button inside it, and clicking anywhere on the card opens it. Make the button log 'deleted' without triggering the card's 'opened' log, using stopPropagation, and log the bubble order when clicking the card itself.

## Starter

```javascript
const card = document.querySelector('.card');
const del = document.querySelector('.card button');
// TODO: card click logs 'opened'
// TODO: button click logs 'deleted' and stops bubbling
```

## Hints

- The button's handler runs first because events start at the target and bubble up.
- stopPropagation goes in the inner element's handler, not the outer one.
- Both handlers receive the same event object as it travels.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


