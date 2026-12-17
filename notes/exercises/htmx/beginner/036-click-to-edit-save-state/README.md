
# 036 — Click to Edit: the Save Half

## Concept

The edit half of inline editing is a form that submits with hx-put or hx-post and swaps itself back to the updated view fragment with outerHTML, with a cancel control that GETs the view fragment again.

## Task

Build the edit form for the profile row: a form with the name input that POSTs to /profile/name and swaps back to the read-only row, plus a Cancel button that GETs /profile/name/view to abandon ship without saving. Two exits, only one of them writes.

## Starter

```html
<form hx-post='/profile/name'>
<input name='display_name' value='Captain Biscuit'>
<button>Save</button> <button type='button'>Cancel</button></form>
```

## Hints

- The form's swap should replace the form itself so the returned view fragment lands exactly where the form was.
- Cancel is just another GET for the view fragment — give the button its own hx-get, target and swap.
- hx-put and hx-delete exist too; many backends accept POST for simplicity, and either is fine here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


