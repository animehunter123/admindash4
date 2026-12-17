
# 060 — aria-expanded: Say What the Button Does

## Concept

Disclosure buttons expose state via aria-expanded and control their region via aria-controls; the region's hidden state must match.

## Task

Build an accessible collapsible 'Advanced options' section: the button carries aria-expanded and aria-controls, the panel has the matching id, and keyboard users can toggle it with Enter/Space natively (it's a real button).

## Starter

```jsx
function Disclosure() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  // TODO: button aria-expanded={open} aria-controls={panelId}; panel id + hidden logic
  return <div />;
}
```

## Hints

- Use a real <button> — keyboard support then comes free.
- aria-expanded takes the boolean state directly.
- Keep the panel in the DOM and hide it, or unmount it — either is fine if aria stays truthful.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


