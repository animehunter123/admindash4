
# 096 — Widget Launcher Grid

## Concept

A launcher renders a filtered, ordered collection where visibility rules (login-only widgets) are data-driven filters over one list.

## Task

Build the widgets home section: widgets have { id, title, loginOnly, order }; anonymous visitors never see login-only widgets (not even grayed out), logged-in users see all, both sorted by order — and when ALL widgets are login-only, the whole section disappears for visitors.

## Starter

```jsx
function WidgetSection({ widgets }) {
  const { user } = useAuth();
  // TODO: visible = widgets.filter(...).sort(by order); render null if empty
  return <section />;
}
```

## Hints

- Visibility is a filter, not a render-time hide — hidden data should not ship to the DOM.
- Empty-after-filter means render nothing, heading included.
- Sort a COPY ([...widgets]) — never mutate props.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


