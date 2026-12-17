
# 029 — Server Says No, Politely

## Concept

When server-side validation fails, the server returns the form fragment again with error messages, and htmx swaps it back in — often using a non-200 status that htmx still swaps when configured or when the response targets the form.

## Task

Build a username registration form POSTing to /register that, on an invalid name, re-renders itself with the typed value preserved and a red error under the field. Your markup job: make the form replace itself (outerHTML-style) so the returned form can take its place.

## Starter

```html
<form id='reg-form' hx-post='/register'>
<label>Username <input name='username'></label>
<button>Register</button></form>
```

## Hints

- For the returned form to replace the old one, think about which swap mode swaps the form element itself.
- The server returns a whole form, not just an error string — that is what makes preserved values and inline errors possible.
- Investigate how htmx treats 422 responses and what hx-target plus swap settings make the swap happen anyway.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


