
# 051 — Turn On the Narrator

## Concept

Calling htmx.logAll() in the browser console logs every htmx event, request and swap, turning invisible attribute behavior into a readable story.

## Task

Take any earlier exercise that misbehaves (or pretend the active-search input does), open the console, enable htmx logging, and write down the sequence of events for one keystroke — request issued, response received, swap performed. Deliverable: the annotated event trail and the one event that tells you the swap happened.

## Starter

```html
<input name='q' hx-get='/contacts/search' hx-trigger='keyup changed delay:300ms' hx-target='#results'>
<div id='results'></div>
<!-- Console first, conclusions second. -->
```

## Hints

- htmx is exposed as a global object, so its methods are callable straight from DevTools.
- Look for events whose names mention beforeRequest, afterRequest and afterSwap as the spine of the story.
- Logging is a diagnostic you enable live; nothing in the page markup needs to change.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


