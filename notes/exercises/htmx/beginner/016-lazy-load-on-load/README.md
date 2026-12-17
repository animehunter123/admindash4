
# 016 — Load It When You See It

## Concept

hx-trigger='load' fires the request as soon as htmx processes the element, which lazy-loads a fragment without any user interaction.

## Task

Build a profile page skeleton where the 'Expensive statistics' section is an empty placeholder div that GETs /profile/stats on load and fills itself in. The main page must render instantly; the pie charts can take their sweet time.

## Starter

```html
<h2>Profile</h2>
<div hx-get='/profile/stats' hx-trigger='load'>Crunching numbers…</div>
```

## Hints

- With no hx-target, the placeholder replaces or fills itself depending on the default swap — contents land inside it.
- Placeholder text matters: it is what users stare at while the fragment travels.
- load fires once when the element is processed, including for content swapped in later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


