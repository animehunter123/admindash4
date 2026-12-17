
# 082 — Custom Events with detail

## Concept

new CustomEvent(type, { detail, bubbles }) dispatches typed, data-carrying events through the DOM tree.

## Task

A cart component must announce changes without direct references: dispatch a bubbling 'cart:changed' CustomEvent with detail { count, total } from the cart element, and have a header badge listener update itself purely from event.detail. Also dispatch a non-bubbling variant and observe who misses it.

## Starter

```javascript
const cartEl = document.querySelector('#cart');
function announce(count, total) {
  // TODO: cartEl.dispatchEvent(new CustomEvent('cart:changed', {...}))
}
// TODO: badge listener on document reading event.detail
```

## Hints

- bubbles: true is opt-in for CustomEvent — forgetting it is the classic silent failure.
- detail can carry any value, including objects — no stringification needed.
- Namespacing types like 'cart:changed' avoids collisions with built-in event names.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


