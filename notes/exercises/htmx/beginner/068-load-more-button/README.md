
# 068 — Load More, Honestly

## Concept

The load-more pattern appends the next page with beforeend while the button replaces itself via an out-of-band or outerHTML swap, so the button always points at the following page.

## Task

Build a search-results list showing page 1, with a 'Load more' button that GETs /results?page=2, appends those results to the list, and is itself replaced by a new button for page 3. Two swaps, one click — plan which mechanism handles each half.

## Starter

```html
<ul id='results'><li>Result 1</li><li>Result 2</li></ul>
<button hx-get='/results?page=2' hx-target='#results' hx-swap='beforeend'>Load more</button>
```

## Hints

- The main swap appends results; the button's renewal must come from somewhere — recall how a response can also carry an element aimed at the button's id.
- Give the button a stable id so the replacement can find its predecessor.
- When pages run out, the server simply returns results with no new button, and the trail ends cleanly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


