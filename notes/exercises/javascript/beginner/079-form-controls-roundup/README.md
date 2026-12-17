
# 079 — Form Controls Roundup

## Concept

Checkboxes expose .checked, radio groups share a name with one .checked, and selects expose .value of the chosen option.

## Task

A picnic form has a 'vegetarian' checkbox, size radios (S/M/L), and a drink <select>. On submit, build a summary object from all three control types and print it — no page reload allowed.

## Starter

```javascript
const form = document.querySelector('#picnic');
// TODO: on submit, read checkbox, checked radio, and select value
// TODO: preventDefault and log the summary object
```

## Hints

- A radio group is queried with a selector like input[name="size"]:checked.
- checkbox.checked is a boolean; checkbox.value is not what you want here.
- Read control values inside the submit handler, at submit time, not on page load.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


