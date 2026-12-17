
# 072 — Confirm, But Pretty

## Concept

htmx fires an htmx:confirm event before honoring hx-confirm; a listener can prevent the default dialog and substitute a custom confirmation UI, answering via the event's detail.

## Task

Upgrade the dragon deletion: keep hx-confirm on the button, but intercept the confirm event with a small script or hx-on handler so a styled in-page dialog asks instead of the browser's gray box. The request must only proceed when the user clicks your dialog's 'Yes, delete the dragon' button.

## Starter

```html
<button hx-post='/dragon/delete' hx-confirm='Delete the dragon?' hx-target='#dragon-status'>Delete my dragon</button>
<p id='dragon-status'>Dragon: alive.</p>
<div id='confirm-dialog' hidden>Really delete? <button>Yes</button></div>
```

## Hints

- The event detail carries a way to issue the request once your UI gets a yes — read the event's shape in the docs or console.
- Preventing the default on the event is what stops the native dialog from appearing.
- This is the one exercise where a small script block is the honest tool; keep it under a dozen lines.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


