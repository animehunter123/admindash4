
# 050 — Colocate It or Drill It?

## Concept

State should live as low as possible (colocation); lifting/context is for state genuinely shared across distant subtrees.

## Task

Refactor a prop-drilled settings page: a tooltip's open state is drilled through four layers but used by one leaf (move it down into the leaf), while the username IS used everywhere (lift it to context) — justify each move in comments.

## Starter

```jsx
// Before: App -> Page -> Panel -> Card -> Tooltip(open, setOpen drilled)
// TODO: Tooltip owns its open state; username moves to a UserContext
function Tooltip() { const [open, setOpen] = useState(false); /* ... */ }
```

## Hints

- Ask 'who actually reads this?' — if one leaf, the state belongs there.
- Prop drilling through components that do not use the value is the smell.
- Context for widely-read, rarely-changing values; local state for the rest.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


