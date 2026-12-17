
# 007 — Become the Replacement

## Concept

hx-swap='outerHTML' replaces the target element itself, including its tag and attributes, with the response fragment.

## Task

Build a light-switch button that GETs /switch/toggle and replaces itself entirely with whatever the server returns — an ON button becomes an OFF button, new label, new styling and all. If the button keeps its old label, the swap mode is wrong.

## Starter

```html
<button hx-get='/switch/toggle' hx-swap='outerHTML'>Switch is OFF</button>
<p>Click it. Become someone else.</p>
```

## Hints

- With outerHTML the returned fragment must be a complete element, not bare text meant to sit inside the old one.
- The new element's own hx-* attributes are processed automatically, so the replacement can fetch again.
- Targeting yourself is the default when no hx-target is given, which suits this pattern perfectly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


