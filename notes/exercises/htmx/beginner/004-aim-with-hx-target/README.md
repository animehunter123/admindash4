
# 004 — Aim Before You Fire

## Concept

hx-target takes a CSS selector for the element that receives the response, which does not have to be the element that made the request.

## Task

Build a weather panel with three city buttons — Reykjavik, Lisbon, Tokyo — that all fetch /weather?city=... style endpoints (use /weather/reykjavik and friends) and all render into one shared forecast box. One box, three buttons, zero duplicated markup.

## Starter

```html
<button hx-get='/weather/reykjavik' hx-target='#forecast'>Reykjavik</button>
<button hx-get='/weather/lisbon' hx-target='#forecast'>Lisbon</button>
<div id='forecast'>Pick a city, any city.</div>
```

## Hints

- Every button can share the same hx-target selector; the target is resolved when the request fires.
- An id selector like #forecast is the most common form, but any CSS selector works.
- If a response lands in the wrong place, inspect which element your selector matched first.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


