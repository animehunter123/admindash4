
# 086 — Mini-Project: Live Search Page

## Concept

A complete live search page integrates active search, an indicator, a results target and an empty-state fragment into one small feature.

## Task

Mini-project: build a recipe search page with one input that searches /recipes/search as you type (debounced, change-guarded), a spinner while searching, results swapped into a grid, and a server-returned 'No soup for you' empty state when nothing matches. Assemble it from your earlier patterns without peeking at a framework.

## Starter

```html
<h1>Recipe Finder</h1>
<input name='q' placeholder='Search recipes…'>
<div id='recipe-results'>Type something delicious.</div>
```

## Hints

- You have built every ingredient already: the search trio trigger, the indicator, and a results target.
- The empty state is the server's fragment for zero results, not a client-side special case.
- Finish by testing the mean cases: one character, no results, and clearing the box back to empty.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


