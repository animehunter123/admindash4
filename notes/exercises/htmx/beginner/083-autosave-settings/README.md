
# 083 — Autosave, No Button

## Concept

Autosave combines a change or debounced keyup trigger with hx-post and a small 'Saved' indicator, removing the save button from settings-style forms entirely.

## Task

Build a preferences panel with a nickname input and a notifications checkbox that each POST to /preferences/autosave when changed, with a 'Saving… / Saved' status line that lights up during the request. No save button exists. The button union has been notified.

## Starter

```html
<input name='nickname' value='Figa'>
<label><input type='checkbox' name='notify' checked> Email me things</label>
<span id='save-state'></span>
```

## Hints

- Different controls want different triggers: text wants debounce, a checkbox wants plain change.
- Each control can target the shared status line for its feedback while its value posts — target and payload are separate concerns.
- Autosave's danger is silent failure; revisit your error-handling exercise and give failures a visible home.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


