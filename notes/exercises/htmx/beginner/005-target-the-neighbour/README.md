
# 005 — Mind the Neighbor

## Concept

hx-target supports extended selectors such as next, previous, closest and find, which locate the target relative to the requesting element.

## Task

Build a list of three chore cards, each with its own 'Mark done' button that GETs /chores/done and updates only the status span sitting next to that button. No ids allowed — the whole point is that each card is identical markup.

## Starter

```html
<div class='chore'><span class='status'>Pending</span>
<button hx-get='/chores/done'>Mark done</button></div>
<div class='chore'><span class='status'>Pending</span>
<button hx-get='/chores/done'>Mark done</button></div>
```

## Hints

- Look up the extended selector that finds an ancestor first, then a descendant inside it.
- closest .chore combined with find .status is the shape of the answer — as a single hx-target value.
- Relative targets are what make repeated, server-rendered rows practical without unique ids everywhere.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


