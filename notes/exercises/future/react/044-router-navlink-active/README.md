
# 044 — NavLink Knows Where You Are

## Concept

NavLink adds active styling via its isActive render prop/className function, matching the current URL.

## Task

Style the mini-admindash nav so the current section's link gets the blue pill treatment (like admindash's active nav), using NavLink's className function — including making Home match only exactly, not as a prefix of everything.

## Starter

```jsx
import { NavLink } from 'react-router-dom';
// TODO: <NavLink to='/board' className={({isActive}) => isActive ? 'pill active' : 'pill'}>
// Home needs the `end` prop
```

## Hints

- className receives { isActive } — return the right classes per state.
- Without `end`, '/' is active on every page because everything starts with '/'.
- aria-current is set by NavLink automatically when active — a free accessibility win.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


