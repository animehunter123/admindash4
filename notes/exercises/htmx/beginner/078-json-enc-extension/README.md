
# 078 — Speak JSON When Asked

## Concept

The json-enc extension changes a request's encoding so form values are sent as a JSON body instead of form data, for APIs that insist on JSON while the UI stays htmx-shaped.

## Task

Build a small form that POSTs to /api/preferences with the json-enc extension enabled on it, sending theme and language as a JSON payload. Include a comment naming the content type the server should expect, and one reason a fragment-returning endpoint usually does not need this.

## Starter

```html
<form hx-post='/api/preferences' hx-target='#pref-msg'>
<input name='theme' value='dark'><input name='language' value='en'>
<button>Save</button></form>
<div id='pref-msg'></div>
```

## Hints

- The extension script must load and the form must opt in with hx-ext naming it — two separate steps.
- The extension changes the request body format only; targets and swaps behave exactly as before.
- Verify in the Network tab's payload view: JSON looks like an object, form data looks like pairs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


