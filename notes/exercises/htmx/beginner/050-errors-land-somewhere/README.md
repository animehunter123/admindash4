
# 050 — Errors Land Somewhere

## Concept

htmx fires htmx:responseError and related events on failed requests, and by default does not swap 4xx/5xx responses; hx-on handlers or a small listener can route errors to a visible error area.

## Task

Build a 'Load my report' button GETting /reports/mine, with an error banner area wired so that if the request fails, the banner shows 'That report is having a day off.' instead of the page silently doing nothing. Use an hx-on handler for the response-error event.

## Starter

```html
<button hx-get='/reports/mine' hx-target='#report'>Load my report</button>
<div id='error-banner' hidden></div>
<div id='report'></div>
```

## Hints

- The handler name needs the htmx lifecycle spelling — look at how after-request was written and adapt it.
- Unhiding the banner and setting its text is a two-statement handler; keep it inline-sized.
- Silence on failure is htmx's default manners, which is why an explicit error surface is a deliberate design step.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


