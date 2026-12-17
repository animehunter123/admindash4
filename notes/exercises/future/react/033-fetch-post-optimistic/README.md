
# 033 — Optimistic: Show It Before It Lands

## Concept

Optimistic updates mutate local state immediately, then reconcile or roll back when the server answers.

## Task

A bookmark 'star' toggle updates instantly on click, fires a fake save that randomly fails, and rolls back with a brief 'could not save' note when it does — the UI must never lie for long.

## Starter

```jsx
function StarButton({ initialStarred }) {
  const [starred, setStarred] = useState(initialStarred);
  const [note, setNote] = useState('');
  // TODO: toggle optimistically; fake save; rollback + note on failure
  return <button>{starred ? '★' : '☆'}</button>;
}
```

## Hints

- Save the previous value before flipping, so rollback is trivial.
- Clear the note on the next attempt.
- Random failure via Math.random() makes the rollback path actually get exercised.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


