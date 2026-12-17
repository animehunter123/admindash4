
# 024 — The Spinning Class

## Concept

During a request htmx adds the htmx-request class to the requesting element, and elements with the htmx-indicator class become visible while an ancestor or target carries that class.

## Task

Build a 'Fetch the weather' button containing a span labeled '…loading' styled as an htmx-indicator, so the text only appears while the GET to /weather/now is in flight. Before the click and after the swap, it must be invisible.

## Starter

```html
<button hx-get='/weather/now' hx-target='#wx'>Fetch weather <span class='htmx-indicator'>…loading</span></button>
<div id='wx'></div>
```

## Hints

- Indicators are hidden by default CSS that htmx's class toggling overrides — no hx-indicator attribute is needed for this basic form.
- The indicator usually lives inside the requesting element so it inherits the htmx-request class context.
- A slow endpoint makes this testable; a fast one makes the spinner a rumor.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


