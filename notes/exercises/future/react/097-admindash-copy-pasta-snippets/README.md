
# 097 — CopyPasta: Click-to-Copy Snippets

## Concept

A snippet board pairs clipboard writes (navigator.clipboard) with per-item transient 'Copied!' feedback state.

## Task

Build a CopyPasta board: snippet cards (title + code/text body) each with a Copy button writing the body to the clipboard, showing 'Copied!' on that card only for 2 seconds, with a fallback message if the clipboard API rejects.

## Starter

```jsx
function SnippetCard({ snippet }) {
  const [copied, setCopied] = useState(false);
  // TODO: copy handler with navigator.clipboard.writeText + try/catch; timeout resetting copied
  return <article />;
}
```

## Hints

- The timeout id needs cleanup — an unmounted card must not setState.
- Per-card state lives IN the card component, so only one card shows feedback.
- Clipboard requires a secure context in real browsers; the catch branch is not optional decoration.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


