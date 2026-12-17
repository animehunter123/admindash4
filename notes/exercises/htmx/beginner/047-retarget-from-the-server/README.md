
# 047 — The Server Changes Its Mind

## Concept

HX-Retarget and HX-Reswap response headers override the requesting element's hx-target and hx-swap for that one response, letting the server redirect an error fragment to a dedicated error area.

## Task

Build a comment form that normally POSTs to /comments and targets the comment list with beforeend — but arrange the page so that when the server rejects a comment it can retarget the response into a red error box above the form instead. Set up both regions and note which side (HTML or server) owns each decision.

## Starter

```html
<div id='comment-error'></div>
<form hx-post='/comments' hx-target='#comments' hx-swap='beforeend'>
<input name='text'><button>Comment</button></form>
<div id='comments'></div>
```

## Hints

- Nothing new goes in the form's attributes for the error case — the override arrives as response headers.
- The error box needs a stable id precisely so the server can name it in HX-Retarget.
- This pattern keeps the happy path declarative in HTML while giving the server an escape hatch for failures.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


