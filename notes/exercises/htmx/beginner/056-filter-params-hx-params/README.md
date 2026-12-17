
# 056 — Customs Inspection for Parameters

## Concept

hx-params controls which parameters a request includes: '*' for all, 'none' for none, a comma list to allow only named fields, or 'not ...' to exclude specific ones.

## Task

Build a search form that contains a hidden tracking field named 'utm_source' which must never be sent to /search/results. Use hx-params to exclude it while the visible query field still travels. Verify in the request URL that the tracker stayed home.

## Starter

```html
<form hx-get='/search/results' hx-target='#results'>
<input name='q'><input type='hidden' name='utm_source' value='spring-campaign'>
<button>Search</button></form>
<div id='results'></div>
```

## Hints

- The exclusion syntax starts with the word not followed by the field names to drop.
- hx-params filters what htmx collects; it does not change the fields' values or visibility.
- Allowlists (naming only what may go) are stricter than denylists and age better as forms grow.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


