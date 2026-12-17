
# 067 — Find It Inside

## Concept

The find extended target selector swaps into a descendant of another element, letting a request update a precise inner region of a card or row.

## Task

Build a server-status card containing a header, a big status light span and a footer. A 'Recheck' button on the card GETs /status/recheck and updates only the status light inside the card, using find rather than a page-wide id — the card markup should be reusable twice on one page.

## Starter

```html
<div class='card'><h4>API</h4><span class='light'>unknown</span>
<button hx-get='/status/recheck'>Recheck</button></div>
```

## Hints

- Chain relative selectors: first climb to the card, then find the light inside it.
- An id-based target breaks the moment the card appears twice; relative selectors are the reusable-component answer.
- The button, target and light all living in one card is what makes the relative path short.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


