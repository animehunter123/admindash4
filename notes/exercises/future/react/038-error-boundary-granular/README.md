
# 038 — Many Small Fire Doors

## Concept

Placing boundaries around independent regions limits a crash's blast radius to that region.

## Task

Lay out a dashboard with sidebar, board and widgets regions, each in its OWN boundary with a region-specific fallback, then make the widgets region explode and show the other two regions alive and interactive.

## Starter

```jsx
function Dashboard() {
  return (<div>
    <ErrorBoundary fallback={<p>Sidebar unavailable</p>}><Sidebar /></ErrorBoundary>
    {/* TODO: board and widgets regions, same pattern */}
  </div>);
}
```

## Hints

- Accept a fallback prop so one boundary class serves all regions.
- One boundary around everything would blank the whole dashboard — that is the anti-pattern being fixed.
- Keep fallbacks honest: name the region that failed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


