
# 045 — Redirect, Server's Orders

## Concept

The HX-Redirect response header makes the browser navigate to a new URL after an htmx request, unlike a normal HTTP redirect which htmx would follow silently behind the scenes.

## Task

Build a login form that POSTs to /login and, on success, expects the server to send HX-Redirect: /dashboard so the whole browser navigates there. Explain in a comment in your markup why a plain 302 from an AJAX request would not visibly change the page.

## Starter

```html
<form hx-post='/login' hx-target='#login-error'>
<input name='user'><input name='pass' type='password'>
<button>Log in</button></form>
<div id='login-error'></div>
```

## Hints

- The form still needs a target for the failure case, where an error fragment comes back instead of the header.
- fetch-based requests follow HTTP redirects automatically, so the login response would be the dashboard's HTML arriving as a fragment — not a navigation.
- Your deliverable is the form plus the comment; the header itself is set by server code you can stub mentally.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


