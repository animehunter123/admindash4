
# 027 — The Form That Stays Put

## Concept

Putting hx-post on a form submits all its named fields via AJAX on submit and swaps the response, replacing the classic full-page form round trip.

## Task

Build a newsletter signup form with an email input that POSTs to /newsletter/signup and replaces a message area below with the server's welcome (or scolding). Submitting must never reload the page — the scrollbar position is your witness.

## Starter

```html
<form hx-post='/newsletter/signup' hx-target='#msg'>
<label>Email <input name='email' type='email' required></label>
<button>Sign me up</button></form>
<div id='msg'></div>
```

## Hints

- A form's default trigger is submit, so no hx-trigger is needed — the button just submits.
- All named inputs inside the form are sent automatically; hx-include is for values outside it.
- Native validation like required and type=email still runs before htmx sends anything.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


