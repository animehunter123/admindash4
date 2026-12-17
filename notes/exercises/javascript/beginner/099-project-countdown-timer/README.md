
# 099 — Project: Countdown Timer

## Concept

A small project combining setInterval, date arithmetic and DOM rendering.

## Task

Build a countdown to a target time 90 seconds from page load: display mm:ss, update every second, stop cleanly at zero with a 'Time!' message, and never display negative seconds if the tab sleeps past the deadline.

## Starter

```javascript
const target = Date.now() + 90 * 1000;
// TODO: tick(): compute remaining, format mm:ss, render
// TODO: setInterval(tick, 1000); stop at zero
```

## Hints

- Recompute remaining from Date.now() each tick instead of decrementing — it survives tab sleep.
- Math.max(0, remaining) clamps the display at zero.
- clearInterval inside tick when remaining hits zero, then show the final message once.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


