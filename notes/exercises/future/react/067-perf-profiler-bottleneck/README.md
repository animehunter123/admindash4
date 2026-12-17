
# 067 — Profiler: Find the Expensive One

## Concept

React DevTools Profiler (and the <Profiler> API) measures commit durations and per-component render counts to locate waste.

## Task

Wrap a sluggish dashboard in <Profiler> with an onRender callback logging phase and actualDuration, interact with it, identify the component dominating render time from your logs, and fix that one thing (memo, split, or cheaper render).

## Starter

```jsx
import { Profiler } from 'react';
function onRender(id, phase, actualDuration) { console.log(id, phase, actualDuration); }
// TODO: wrap dashboard; interact; record findings + fix in comments
```

## Hints

- actualDuration is the number to compare across interactions.
- 'mount' vs 'update' phases tell different stories.
- Fix the measured bottleneck, not the one you suspected — write down both.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


