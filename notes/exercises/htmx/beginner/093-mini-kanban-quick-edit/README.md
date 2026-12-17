
# 093 — Mini-Project: Kanban Card Quick-Edit

## Concept

Kanban card quick-edit applies the click-to-edit pattern inside a board column: the card swaps to a small form and back, without a modal or page change.

## Task

Mini-project: build one kanban column with two cards; clicking a card's title GETs /kanban/cards/4/edit into the card, and its form POSTs back to the card's normal view with the new title. A Cancel control restores the view. The rest of the board must not reload, flicker or comment on the edit.

## Starter

```html
<section class='column'><h3>Doing</h3>
<div class='card' id='card-4'><span>Fix the flaky test</span> <button>Edit</button></div>
<div class='card' id='card-5'><span>Water the code</span></div></section>
```

## Hints

- This is click-to-edit wearing a kanban hat: view fragment, edit fragment, outerHTML between them.
- Stable card ids are what keep the edit aimed at one card among many identical siblings.
- If the edit form replaces the whole column, your target climbed too high — closest-thinking applies.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


