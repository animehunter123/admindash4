
# 082 — Check It When They Leave

## Concept

Triggering a validation request on blur or focusout lets a single field be checked by the server as the user leaves it, returning a small feedback fragment beside the field.

## Task

Build a signup email field that POSTs to /signup/validate-email when the user tabs or clicks away from it, showing a tick or a grumble in a feedback span. Typing must not trigger it — this field minds its own business until you leave.

## Starter

```html
<label>Email <input name='email' type='email'></label>
<span id='email-feedback'></span>
```

## Hints

- The trigger event you want fires when the field loses focus; htmx also offers a focusout variant worth comparing.
- The field validates itself, so the input carries the request attributes and targets the feedback span.
- Pairing blur validation with a final full-form submit covers both early feedback and completeness.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


