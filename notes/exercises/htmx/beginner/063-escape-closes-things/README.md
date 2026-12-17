
# 063 — Escape Hatch

## Concept

Listening for keyup on the document or body with a key filter creates global keyboard shortcuts, such as Escape closing a modal or '/' focusing a search box.

## Task

Build a page with a search input and a hidden 'shortcut help' overlay, plus an invisible listener element that GETs nothing but uses a filtered document-level keyup trigger with hx-on to close the overlay when Escape is pressed anywhere. Wire the trigger; the handler just hides the overlay.

## Starter

```html
<div id='help-overlay'>Press Escape to close me. Anywhere. Go on.</div>
<div id='esc-listener'></div>
```

## Hints

- from:document widens the ear; the bracket filter narrows it back down to one key.
- The listener element needs no hx-get of its own if hx-on does the work — triggers and handlers can cooperate.
- Global keys are powerful and rude in equal measure: never hijack keys while the user is typing in a field without thinking.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


