
# 035 — Click to Edit: the View Half

## Concept

Inline editing starts with a read-only fragment whose button GETs an edit form fragment and swaps it in with outerHTML, so view and edit states are both server-rendered fragments.

## Task

Build the view half of a click-to-edit profile row: it shows 'Display name: Captain Biscuit' with an Edit button that GETs /profile/name/edit and replaces the whole row with the editing form the server returns.

## Starter

```html
<div class='row'><span>Display name: Captain Biscuit</span>
<button hx-get='/profile/name/edit'>Edit</button></div>
```

## Hints

- The button should target the row, not itself, so the incoming form can replace the entire view state.
- outerHTML is the swap that lets a div be replaced by a form without nested-form invalidity.
- The view fragment and edit fragment are two separate server responses; your job is only wiring the transition.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


