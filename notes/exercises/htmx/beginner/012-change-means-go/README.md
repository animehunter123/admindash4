
# 012 — Changed Your Mind? Fetch

## Concept

hx-trigger='change' fires the request when a form control's value is committed, which is the natural trigger for selects and checkboxes.

## Task

Build a pizza-size select (Small / Medium / Regrettably Large) that GETs /pizza/price for the chosen size and updates a price line the moment the selection changes — no submit button allowed at the pizzeria.

## Starter

```html
<select name='size' hx-get='/pizza/price' hx-target='#price'>
<option value='small'>Small</option><option value='medium'>Medium</option>
<option value='large'>Regrettably Large</option></select>
<p id='price'>Choose wisely.</p>
```

## Hints

- A select's value is sent automatically because the requesting element is a named form control.
- change fires when the selection is committed, unlike keyup-style triggers meant for text inputs.
- The select needs a name attribute or the server receives nothing to price.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


