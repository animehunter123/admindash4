
# 039 — Delete the Row, Keep the Table

## Concept

Row deletion combines hx-delete or hx-post, hx-confirm, hx-target on the row and hx-swap='outerHTML' or delete so only that row leaves the table.

## Task

Build a three-row inventory table where each row has a Delete button that asks for confirmation, POSTs to that item's delete endpoint (such as /items/3/delete), and removes just its own row. The table headers and surviving rows must not flicker, reload or hold a grudge.

## Starter

```html
<table><tr id='row-3'><td>Left-handed screwdriver</td>
<td><button>Delete</button></td></tr></table>
```

## Hints

- Target the row from the button using closest tr — the relative-selector exercise pays off here.
- Two swap choices both work: delete ignores the response, outerHTML trusts the server to return nothing.
- hx-confirm belongs on the same button as the request so canceling sends nothing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


