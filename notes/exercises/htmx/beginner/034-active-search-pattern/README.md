
# 034 — Active Search, Assembled

## Concept

Active search combines hx-get, hx-trigger='keyup changed delay:300ms', hx-target and an indicator so results update as the user types, with no submit button.

## Task

Assemble the full active-search pattern for a contacts directory: an input named 'q' that searches /contacts/search as you type, shows a small searching indicator, and renders results into a list below. This is the exact pattern admindash-style sidebars live on — build it cleanly.

## Starter

```html
<input name='q' placeholder='Search contacts…'>
<span class='htmx-indicator'>Searching…</span>
<div id='contact-results'></div>
```

## Hints

- You need five attributes cooperating on the input; list them from the earlier exercises before writing.
- The indicator needs to be associated with the input's requests — revisit how hx-indicator or nesting achieves that.
- Test the edge cases: empty query, fast typing, and deleting back to the original text.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


