
# 019 — Hand-Picked Passengers

## Concept

hx-include accepts any CSS selector, so a request can gather values from scattered individual fields rather than a whole form.

## Task

Build a flight-price checker with a 'from' input on the left of the page, a 'to' input on the right, and a search button in the footer that GETs /flights/prices including exactly those two fields and nothing else on the page.

## Starter

```html
<input id='from-city' name='from' value='Oslo'>
<input id='to-city' name='to' value='Bergen'>
<button hx-get='/flights/prices' hx-target='#prices'>Check prices</button>
<div id='prices'></div>
```

## Hints

- A selector list with commas can name several specific elements in one hx-include.
- hx-include can also use relative selectors like closest form — useful when markup repeats.
- Fields the selector does not match stay home, which is the entire point of hand-picking.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


