
# 001 — Hello, Fragment

## Concept

hx-get issues a GET request on click and swaps the returned HTML fragment into the page.

## Task

Build a button labeled 'Summon the cat fact' that fetches a fragment from /fragments/cat-fact and shows it under the button. The server does the clever part; your job is just to ask nicely and make room for the answer.

## Starter

```html
<button hx-get='/fragments/cat-fact' hx-target='#fact'>Summon the cat fact</button>
<div id='fact'>No fact yet. The cat is judging you.</div>
```

## Hints

- hx-get goes on the element the user clicks, not on the element that receives the HTML.
- By default the response replaces the clicking element itself, which is why this starter pairs hx-get with a target.
- Check the Network tab: a successful attempt is a GET to /fragments/cat-fact returning HTML, not JSON.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


