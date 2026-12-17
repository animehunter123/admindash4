
# 075 — One Light for the Whole App

## Concept

htmx toggles htmx-request on the requesting element and, with hx-indicator pointed at a shared element, a single global activity indicator can serve every request on the page.

## Task

Build a page skeleton for a small admin app: a top progress bar element, and three different fragment-loading controls (a refresh button, a lazy panel, a search input) that all light the same top bar via hx-indicator. Any request, one light.

## Starter

```html
<div id='topbar-progress' class='htmx-indicator'>━━━━━━━━ working</div>
<button hx-get='/panels/summary' hx-target='#summary'>Refresh summary</button>
<div id='summary'></div>
```

## Hints

- Every requester repeats the same hx-indicator selector — consistency is the entire implementation.
- The indicator element still needs the htmx-indicator class so visibility follows the request class.
- Admire the trade-off: a global light says 'something is happening', never what — pair it with local spinners for big panels.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


