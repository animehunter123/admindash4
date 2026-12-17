
# 094 — Mini-Project: Admin Status Select

## Concept

An inline status select in an admin table POSTs its change immediately and swaps in a small confirmation fragment, combining change triggers with row-level feedback.

## Task

Mini-project: build a users table where each row's role select (Viewer / Editor / Admin) POSTs to that user's role endpoint on change, with a tiny per-row 'Saved' flash appearing beside it. Promoting someone to Admin should feel appropriately weighty and instant.

## Starter

```html
<table><tr id='user-8'><td>bob</td><td>
<select name='role'><option>Viewer</option><option>Editor</option><option>Admin</option></select>
<span class='row-flash'></span></td></tr></table>
```

## Hints

- The select issues its own request on change and targets its row's flash span — relative selectors keep rows independent.
- A confirm on the Admin option is tempting; decide whether hx-confirm on change helps or just annoys, and note why.
- The server's response can be as small as the word Saved — small fragments are a feature.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


