
# 020 — Packing Extra Values

## Concept

hx-vals adds extra name/value pairs to a request as a JSON object, on top of whatever the element and hx-include already send.

## Task

Build a 'Report this comment' button that POSTs to /comments/42/report and additionally sends a source value of 'web-ui' and a reason of 'spam' that appear nowhere as visible fields on the page. The server should receive three pieces of information; the page shows one button.

## Starter

```html
<button hx-post='/comments/42/report' hx-target='#report-status'>Report as spam</button>
<span id='report-status'></span>
```

## Hints

- hx-vals is written as JSON with quoted keys inside the attribute — mind your quote style.
- Values in hx-vals override same-named field values if there is a clash.
- Use single quotes for the HTML attribute so the JSON double quotes survive intact.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


