
# 081 — The Browser Asks Why

## Concept

hx-prompt shows a browser prompt dialog before the request and sends the entered text as the HX-Prompt header, a quick way to collect one small value.

## Task

Build a 'Rename file' button that POSTs to /files/7/rename and uses hx-prompt to ask 'New name?' — the typed name travels in a header for the server to read. Note in a comment why a real rename feature graduates to a modal form instead.

## Starter

```html
<button hx-post='/files/7/rename' hx-target='#file-row'>Rename file</button>
<span id='file-row'>quarterly-report-final-v2-FINAL.txt</span>
```

## Hints

- hx-prompt, like hx-confirm, needs no JavaScript — the dialog text is the attribute value.
- Canceling the prompt cancels the request entirely, same as confirm.
- The answer arrives as a header, not a form field, which is why servers must know to look for it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


