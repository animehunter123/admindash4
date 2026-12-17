
# 022 — Are You Really Sure?

## Concept

hx-confirm shows a browser confirmation dialog with the given text and only sends the request if the user accepts.

## Task

Build a 'Delete my dragon' button that POSTs to /dragon/delete but first asks 'Delete the dragon? He has a family.' with hx-confirm. Canceling must produce no request at all — check the Network tab to be sure the dragon survives cowardice.

## Starter

```html
<button hx-post='/dragon/delete' hx-target='#dragon-status'>Delete my dragon</button>
<p id='dragon-status'>Dragon: alive and smug.</p>
```

## Hints

- hx-confirm is a plain attribute holding the message text; no JavaScript is involved.
- The native confirm dialog is functional but unstylable — a later exercise replaces it with a custom event.
- A canceled confirm means zero network activity, which is easy to verify and worth verifying.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


