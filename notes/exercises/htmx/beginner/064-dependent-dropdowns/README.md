
# 064 — Pick a Country, Get Cities

## Concept

Dependent dropdowns use hx-trigger='change' plus hx-target on a second select, whose options fragment the server renders based on the first select's value.

## Task

Build a country select that, on change, GETs /geo/cities for the chosen country and replaces the contents of a city select below it. Changing country must always refresh the cities — yesterday's cities for a new country are how packages get lost.

## Starter

```html
<select name='country' hx-get='/geo/cities' hx-target='#city-select'>
<option value='no'>Norway</option><option value='jp'>Japan</option></select>
<select id='city-select' name='city'><option>Pick a country first</option></select>
```

## Hints

- The first select targets the second select element itself; decide whether the response is options (innerHTML) or a whole new select (outerHTML).
- The country value travels automatically because the select is a named control issuing the request.
- Returning a whole replacement select lets the server also set its name, disabled state and hx attributes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


