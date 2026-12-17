
# 002 — Post It, Don't Reload It

## Concept

hx-post sends a POST request and swaps the response fragment in, without a full page reload.

## Task

Make a 'Wave at the server' button that POSTs to /actions/wave and drops the returned greeting into a status line. Each click should replace the previous greeting, not stack them like unread notifications.

## Starter

```html
<button hx-post='/actions/wave' hx-target='#status'>Wave at the server</button>
<p id='status'>Nobody has waved yet.</p>
```

## Hints

- hx-post works on any element, including a plain button outside a form.
- A POST with no form and no extra values sends an empty body; that is fine for a wave.
- If the whole page reloads, something other than htmx handled the click — check the script tag is loaded.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


