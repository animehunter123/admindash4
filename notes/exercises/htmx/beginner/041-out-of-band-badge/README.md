
# 041 — Meanwhile, in the Header

## Concept

hx-swap-oob='true' on an element inside a response swaps that element into the page element with the matching id, in addition to the main swap.

## Task

Build a page with a cart-count badge in the header showing 0. An 'Add a trombone' button POSTs to /cart/add and its main response updates a mini-cart panel — but the badge must also jump to 1 even though it lives far away in the header. That second update is the out-of-band trick.

## Starter

```html
<header>Shop <span id='cart-count'>0</span></header>
<button hx-post='/cart/add' hx-target='#mini-cart'>Add a trombone</button>
<div id='mini-cart'></div>
```

## Hints

- The OOB element rides inside the server response with its id matching the page element it should replace.
- hx-swap-oob='true' means swap this element outerHTML-style into its namesake; other values choose other swap modes.
- Your markup job is the page side: a stable id on the badge and a main target for the rest of the response.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


