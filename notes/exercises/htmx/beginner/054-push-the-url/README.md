
# 054 — Make the URL Keep Up

## Concept

hx-push-url='true' pushes the request URL into browser history and the address bar when a fragment loads, so back-button and shareable links match what the user sees.

## Task

Extend the tabs exercise: clicking the Reviews tab GETs /products/9/reviews into the panel and also pushes that URL, so copying the address bar and opening it fresh lands on a page that makes sense. Note in a comment what the server must do for that deep link to work.

## Starter

```html
<button hx-get='/products/9/reviews' hx-target='#panel'>Reviews</button>
<div id='panel'></div>
```

## Hints

- hx-push-url can also take an explicit URL value instead of true when the pushed address should differ from the request.
- Pushing a URL the server cannot render standalone creates a beautiful lie — deep links must be real routes.
- The History API does the pushing; htmx also restores content on back navigation when it can.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


