
# 085 — Slow Servers, Calm Pages

## Concept

hx-request can set a per-request timeout (and other fetch options) as JSON, after which the request aborts and error events fire instead of the user staring forever.

## Task

Build a 'Generate annual report' button that GETs /reports/annual with a five-second timeout configured via hx-request, and an error area that explains, in friendly text, that the report is taking too long and to try again. The timeout is a client promise: something will happen by second five.

## Starter

```html
<button hx-get='/reports/annual' hx-target='#report-out'>Generate annual report</button>
<div id='report-error'></div>
<div id='report-out'></div>
```

## Hints

- hx-request takes a JSON object; the timeout key is measured in milliseconds.
- A timed-out request surfaces through the same error events you met in the error-handling exercise — wire the message there.
- Timeouts belong on requests that can legitimately crawl, not as a blanket setting on every click.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


