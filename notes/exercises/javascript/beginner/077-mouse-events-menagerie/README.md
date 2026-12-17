
# 077 — Mouse Events Menagerie

## Concept

mouseenter/mouseleave fire per element without bubbling; mouseover/mouseout bubble from children too.

## Task

Build a hover zoo: a box that logs 'enter'/'leave' as the pointer crosses its border, and a counter showing how many times mouseover fires when moving across its child elements — feel the bubbling difference in your own log.

## Starter

```javascript
const box = document.querySelector('#zoo');
let overCount = 0;
// TODO: mouseenter/mouseleave loggers on box
// TODO: mouseover counter on box
```

## Hints

- Attach both pairs to the same box and move slowly across nested children.
- mouseenter/leave are the pair you usually want for hover styling.
- event.target tells you which descendant the pointer is actually over.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


