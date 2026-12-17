
# 044 — Eavesdropping on the Body

## Concept

hx-trigger with from:body (or from:document) lets an element fire its request when a custom event is dispatched anywhere, which is how HX-Trigger headers and app-wide refresh signals work.

## Task

Build a stock-price widget that GETs /stocks/acme whenever a 'pricesChanged' event fires on the body, plus a cheeky test button that dispatches that event with a one-line hx-on click handler. No polling — the widget only moves when shouted at.

## Starter

```html
<div hx-get='/stocks/acme'>Price appears here.</div>
<button>Shout pricesChanged</button>
```

## Hints

- The from: modifier is part of the hx-trigger value and names where the event is heard from.
- hx-on:click with a small dispatch call is enough for the test button; keep the JavaScript to one line.
- Events from HX-Trigger headers arrive at the body, which is why from:body is the idiomatic pairing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


