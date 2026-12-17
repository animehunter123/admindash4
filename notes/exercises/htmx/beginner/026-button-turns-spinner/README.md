
# 026 — Button, But Make It Busy

## Concept

Combining hx-disabled-elt, an htmx-indicator and a label swap inside the button creates the standard busy-button pattern used across server-rendered apps.

## Task

Build a checkout button that, while POSTing to /checkout, disables itself, hides its 'Pay now' label and shows a 'Processing…' label with a spinner. When the response lands in the receipt area, the button must return to normal — ready to spend again, regrettably.

## Starter

```html
<button hx-post='/checkout' hx-target='#receipt'>
<span>Pay now</span><span class='htmx-indicator'>Processing…</span></button>
<div id='receipt'></div>
```

## Hints

- Two spans, one indicator class: CSS decides which label is visible in each state.
- Pair the indicator with hx-disabled-elt on the same button so busy also means unclickable.
- Test with network throttling or a slow endpoint, otherwise success and spinner finish in the same blink.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


