
# 038 — Dismiss the Modal

## Concept

Closing an htmx-loaded modal usually means swapping the container back to empty, often triggered by a close button inside the fragment or by a server response that targets the container.

## Task

Give the treasure-chest modal a Close button inside the fragment that GETs /modals/empty (an empty response) into the modal container, clearing it. Also add a 'Save the gold' button that POSTs to /chest/save and relies on the server to close the modal — investigate which htmx trick lets a response aimed elsewhere also empty the container.

## Starter

```html
<div class='modal-card'><h3>Treasure Chest</h3><p>Gold. So much gold.</p>
<button>Close</button> <button hx-post='/chest/save'>Save the gold</button></div>
```

## Hints

- An empty response swapped into the container with innerHTML is the simplest close there is.
- For the save-closes-modal case, think back to out-of-band swaps — a response can update more than its target.
- Escape-key and backdrop-click closing need a sprinkle of hx-on or plain JS; the swap-to-empty core stays the same.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


