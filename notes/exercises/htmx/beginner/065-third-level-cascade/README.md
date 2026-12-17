
# 065 — And Then the District

## Concept

Cascading selects chain the dependent-dropdown pattern: each level's replacement fragment carries the hx attributes that wire the next level, because swapped-in content is fully processed by htmx.

## Task

Extend the country/city picker with a third level: choosing a city GETs /geo/districts and fills a district select. The catch to appreciate: the city select arrives as a swapped fragment, yet it must arrive already wired to drive level three.

## Starter

```html
<select name='country' hx-get='/geo/cities' hx-target='#city-wrap'>
<option value='no'>Norway</option><option value='jp'>Japan</option></select>
<span id='city-wrap'><select name='city'><option>—</option></select></span>
<select id='district-select' name='district'><option>—</option></select>
```

## Hints

- Fragments are not inert: htmx processes hx attributes in swapped content automatically, which is what makes chaining possible.
- The server-rendered city fragment must include the hx-get for districts — your page cannot pre-wire an element that does not exist yet.
- Wrap targets in stable container ids so each level has somewhere reliable to land.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


