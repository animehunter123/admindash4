
# 010 — Now You See It, Now You Don't

## Concept

hx-swap='delete' removes the target element from the page and ignores the response body entirely.

## Task

Build a cookie-consent banner (the irony is noted) with a 'Fine, whatever' button that POSTs to /consent/accept and makes the whole banner disappear. The server may return an empty body — the banner should vanish anyway.

## Starter

```html
<div id='banner'><p>We value your privacy and your clicks.</p>
<button hx-post='/consent/accept'>Fine, whatever</button></div>
```

## Hints

- Decide whether the button targets itself or the banner — only one of those removes the whole banner.
- The delete swap does not need the server to return any markup at all.
- This is the simplest swap to test: success is literally nothing appearing where something was.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


