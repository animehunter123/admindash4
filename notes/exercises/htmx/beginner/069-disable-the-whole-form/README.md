
# 069 — Freeze the Whole Form

## Concept

hx-disabled-elt can target a fieldset, disabling every control inside it during a request — the clean way to freeze a form while it saves.

## Task

Build a settings form whose fields all sit inside one fieldset, POSTing to /settings. While the save is in flight, the entire fieldset must go inert — inputs, select and button alike — then thaw when the response lands.

## Starter

```html
<form hx-post='/settings' hx-target='#settings-msg'>
<fieldset id='settings-fields'><input name='nickname'>
<select name='theme'><option>Light</option><option>Dark</option></select>
<button>Save settings</button></fieldset></form>
<div id='settings-msg'></div>
```

## Hints

- A disabled fieldset disables its descendants natively in HTML — htmx just has to toggle the fieldset.
- Point hx-disabled-elt at the fieldset's selector rather than listing every control.
- This prevents the classic mid-save edit, where the user changes a field after its value already left.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


