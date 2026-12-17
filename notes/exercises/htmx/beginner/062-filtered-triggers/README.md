
# 062 — Only If the Stars Align

## Concept

Event filters in square brackets after an hx-trigger event restrict firing to when a JavaScript condition is true, such as a specific key being pressed.

## Task

Build a command-palette input that only GETs /palette/results when the user presses Enter inside it — keyup events for every other key must be ignored. The filter expression is the whole exercise; the endpoint is an afterthought.

## Starter

```html
<input name='cmd' hx-get='/palette/results' hx-target='#palette-results' placeholder='Type, then Enter'>
<div id='palette-results'></div>
```

## Hints

- The filter sits in brackets directly after the event name and can inspect the event object.
- Checking the pressed key means comparing a property of the event against 'Enter'.
- Filters turn chatty events into precise ones without writing an event listener by hand.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


