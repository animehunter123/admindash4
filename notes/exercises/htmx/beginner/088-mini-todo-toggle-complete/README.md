
# 088 — Mini-Project: Todo, Toggle Slice

## Concept

Toggling a todo swaps the item fragment with its updated self via outerHTML, so the server re-renders the row in its new state.

## Task

Mini-project, part two: give each todo item a checkbox (or button) that POSTs to that todo's toggle endpoint, such as /todos/5/toggle, and replaces the whole item with the server's updated version — strikethrough and all. The item's identity must survive the swap.

## Starter

```html
<ul id='todo-list'>
<li id='todo-5'><label><input type='checkbox'> Water the code</label></li>
</ul>
```

## Hints

- Target the li itself and replace it wholesale; patching just the label text fights the pattern.
- The checkbox's change event is the natural trigger here, not click.
- A stable id on the li is what lets repeated toggles keep finding their target.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


