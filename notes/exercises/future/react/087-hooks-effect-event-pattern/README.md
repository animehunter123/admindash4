
# 087 — When It Is Not an Effect

## Concept

Logic responding to a user action belongs in the event handler, not in an effect watching state — effects are for synchronizing with external systems.

## Task

Refactor an anti-pattern: a component sets 'submitted' state and an effect watches it to POST the form and show a toast. Move the POST + toast into the submit handler, delete the state and effect, and list what could double-fire before (StrictMode, re-renders) in comments.

## Starter

```jsx
function BadForm() {
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => { if (submitted) { /* POST + toast */ } }, [submitted]);
  // TODO: move logic into handleSubmit; remove state+effect
  return <form onSubmit={/* ... */} />;
}
```

## Hints

- Ask: 'does this run because the user clicked, or because something external changed?' Click = handler.
- Effects should synchronize (subscriptions, timers, DOM) — not chain app actions.
- The refactored version cannot double-submit from a stray re-render.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


