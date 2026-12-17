
# 055 — Just the Good Slice

## Concept

hx-select picks a fragment out of a larger HTML response by CSS selector, so an endpoint that returns a full page can still feed a small target.

## Task

Build a 'Headline of the day' widget that GETs the full front page from /frontpage but only extracts the element with id 'top-story' into the widget. The endpoint returns everything; your attribute does the cherry-picking.

## Starter

```html
<button hx-get='/frontpage' hx-target='#widget'>Grab top story</button>
<div id='widget'></div>
```

## Hints

- hx-select's selector is matched against the response document, not against the current page.
- This pairs naturally with hx-boost-era sites where endpoints return whole pages.
- If the selector matches nothing, nothing swaps — a silent failure worth testing deliberately once.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


