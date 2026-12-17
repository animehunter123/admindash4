
# 040 — Suspense Boundaries, Plural

## Concept

Separate Suspense boundaries let independent regions load at their own pace instead of blocking each other.

## Task

A profile page has a fast header and a slow activity feed (both lazy or resource-backed): give each its own Suspense boundary so the header paints immediately while the feed shows its own skeleton.

## Starter

```jsx
function ProfilePage() {
  return (<div>
    <Suspense fallback={<p>header…</p>}><ProfileHeader /></Suspense>
    {/* TODO: second boundary for the feed */}
  </div>);
}
```

## Hints

- One shared boundary would hold the header hostage to the feed.
- Fallbacks should reserve roughly the region's layout space to avoid jumps.
- Error boundaries pair with Suspense: one catches loading errors, the other shows pending UI.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


