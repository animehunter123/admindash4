
# 018 — Bring Your Friends

## Concept

hx-include pulls values from other elements into a request; including a form element sends all of that form's named fields.

## Task

Build a filter panel — a form with a category select and a 'min rating' input — plus a separate 'Apply filters' button outside the form that GETs /products with every filter value included. The button is outside the form, so without help it would send nothing.

## Starter

```html
<form id='filters'><select name='cat'><option>Books</option><option>Games</option></select>
<input name='min_rating' type='number' value='4'></form>
<button hx-get='/products' hx-target='#results'>Apply filters</button>
<div id='results'></div>
```

## Hints

- hx-include takes a CSS selector; pointing it at the form's id includes every named control inside.
- Only controls with a name attribute contribute values — unnamed inputs are invisible to requests.
- Check the request's query string to confirm both filter values traveled.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


