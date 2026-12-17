
# 062 — aria-live: Toasts That Speak

## Concept

aria-live regions announce dynamic updates (polite/assertive) to screen readers without moving focus.

## Task

Make admindash-style toast notifications accessible: a visually-hidden live region announces 'Saved' / 'Undid add' as toasts appear, using polite for saves and assertive only for errors, without stealing focus.

## Starter

```jsx
function Toasts({ toasts }) {
  return (<div>
    <div aria-live="polite" className="visually-hidden">{/* TODO: latest message */}</div>
    {/* TODO: visual toast list */}
  </div>);
}
```

## Hints

- Announce the message text inside the live region; changing its content triggers the announcement.
- Keep one persistent live region mounted — mounting it WITH the message can race the announcement.
- Errors get a separate aria-live='assertive' region; everything else stays polite.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


