
# 028 — Search Without Leaving

## Concept

hx-get on a form serializes its fields into the query string, which suits search and filter forms whose state belongs in a URL.

## Task

Build a library search form with a query input and a genre select that GETs /books/search and renders results underneath as the form is submitted. Then change only the genre and submit again — same form, new query string.

## Starter

```html
<form hx-get='/books/search' hx-target='#results'>
<input name='q' placeholder='pirates, probably'>
<select name='genre'><option>All</option><option>Fiction</option></select>
<button>Search</button></form>
<div id='results'></div>
```

## Hints

- GET forms put field values in the URL query string; POST forms put them in the body — watch the Network tab to confirm.
- The form needs no action or method attributes once htmx owns the submission.
- Adding hx-trigger variants to the form can turn this into live search later; plain submit is the honest starting point.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


