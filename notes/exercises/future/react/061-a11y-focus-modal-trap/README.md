
# 061 — Focus Goes Into the Modal

## Concept

Opening a dialog should move focus inside it, Escape should close it, and closing should return focus to the opener.

## Task

Upgrade a confirm modal: on open, focus its first button (via ref + effect); Escape closes; on close, focus returns to the button that opened it. (A full focus trap for Tab is a stretch goal.)

## Starter

```jsx
function ConfirmModal({ open, onClose }) {
  const firstBtnRef = useRef(null);
  // TODO: effect on open: focus first button; keydown listener for Escape
  if (!open) return null;
  return <div role="dialog" aria-modal="true">{/* buttons */}</div>;
}
```

## Hints

- Store the opener element (document.activeElement) before opening, restore on close.
- The Escape listener belongs in an effect with cleanup while open.
- role='dialog' + aria-modal + an aria-label announce the modal's purpose.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


