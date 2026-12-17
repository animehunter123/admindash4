
# 061 — One Night Only

## Concept

The once modifier on hx-trigger makes a trigger fire a single time and then stop listening, ideal for one-shot reveals and first-view loads.

## Task

Build a spoiler shield: a div that GETs /spoilers/movie-ending the first time it is revealed in the viewport and never refetches, no matter how much the reader scrolls up and down afterwards. Combine two modifiers you have met separately.

## Starter

```html
<p>Scroll down for the spoiler, if you must.</p>
<div hx-get='/spoilers/movie-ending'>Spoiler loads once. Choose wisely.</div>
```

## Hints

- Modifiers compose in one hx-trigger value; revealed handles visibility, and a second modifier handles the single firing.
- once applies per trigger, so an element with two triggers could still fire from the other one.
- Compare with revealed's own once-ish behavior and note when explicit once still earns its place.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


