
# 021 — Values With a Little JavaScript

## Concept

Prefixing an hx-vals value with js: evaluates it as JavaScript at request time, so values can be computed from the page when the request fires.

## Task

Build a 'Copy diagnostics' button that POSTs to /diagnostics and sends the browser window's current width, computed live at click time via a js: expression. Resize the window between clicks and prove the sent value changes.

## Starter

```html
<button hx-post='/diagnostics' hx-target='#diag'>Copy diagnostics</button>
<span id='diag'></span>
```

## Hints

- Only the value carrying the js: prefix is evaluated; plain values in the same object stay literal.
- The expression runs when the request is made, not when the page loads — that timing is the feature.
- Keep expressions tiny; anything bigger belongs in a named function the expression calls.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


