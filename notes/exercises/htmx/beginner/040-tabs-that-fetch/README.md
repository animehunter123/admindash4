
# 040 — Tabs Without a Framework

## Concept

Tabs in htmx are buttons that hx-get a panel fragment into one shared panel area, with styling marking the active tab — the server renders each tab's content on demand.

## Task

Build a product page with three tabs — Description, Reviews, Shipping — that GET /products/9/description, /products/9/reviews and /products/9/shipping into a single panel below. Only the first tab's content should load eagerly; the others arrive on click.

## Starter

```html
<nav><button hx-get='/products/9/description' hx-target='#panel'>Description</button>
<button hx-get='/products/9/reviews' hx-target='#panel'>Reviews</button></nav>
<div id='panel'></div>
```

## Hints

- All tabs share one hx-target; the panel never needs to know which tab filled it.
- Loading the first tab can reuse the load trigger on the panel itself.
- Active-tab styling can be handled with a tiny hx-on click handler or server-returned tab bar — pick one and note the trade-off.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


