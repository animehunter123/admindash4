
# 006 — Out With the Old Contents

## Concept

hx-swap='innerHTML', the default swap, replaces the target element's inner contents while keeping the target element itself.

## Task

Make a joke box: a bordered div whose inside is replaced by a fresh joke from /jokes/random every time a 'New joke' button is clicked. The box, its border and its heading must survive every swap; only the joke text changes.

## Starter

```html
<div id='joke-box'><h3>Joke of the moment</h3><p id='joke'>Press the button. Comedy awaits.</p></div>
<button hx-get='/jokes/random'>New joke</button>
```

## Hints

- Decide whether the button should target the whole box or just the paragraph — both work, and the difference is what the server must return.
- innerHTML is the default, so writing it explicitly is optional but makes your intent readable.
- The target element's own attributes and classes are untouched by an innerHTML swap.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


