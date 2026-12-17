
# 009 — Stop the Presses, at the Top

## Concept

hx-swap='afterbegin' inserts the response fragment as the first child of the target, pushing existing content down.

## Task

Build a breaking-news ticker where a 'Fetch latest headline' button GETs /news/latest and inserts each headline above all the previous ones, newest first. Yesterday's news should sink politely downwards.

## Starter

```html
<div id='ticker'><p>08:00 — Local cat still asleep.</p></div>
<button hx-get='/news/latest' hx-target='#ticker'>Fetch latest headline</button>
```

## Hints

- afterbegin is beforeend's mirror image: first child instead of last child.
- The server returns a single headline element; ordering is entirely the swap mode's job.
- If headlines arrive oldest-first, you picked the append mode instead of the prepend mode.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


