
# 066 — Archive Them All

## Concept

A button outside a list can hx-include a set of checkboxes by selector to act on all ticked items at once, sending every checked value in one request.

## Task

Build a mini mailbox: three message rows each with a checkbox named 'ids', and an 'Archive selected' button that POSTs to /mail/archive including exactly the ticked message ids. Archive none, some, and all in your testing — the request payload tells the story.

## Starter

```html
<label><input type='checkbox' name='ids' value='11'> Invoice</label>
<label><input type='checkbox' name='ids' value='12'> Party photos</label>
<button hx-post='/mail/archive' hx-target='#mail-status'>Archive selected</button>
<span id='mail-status'></span>
```

## Hints

- hx-include with an attribute selector can gather every checkbox sharing that name across the page.
- Repeated names in one request arrive server-side as multiple values — that is expected, not a bug.
- Unchecked checkboxes contribute nothing, which conveniently makes 'none selected' an empty request to handle.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


