
# 077 — Confirm Modal Meets Undo Toast

## Concept

Destructive actions pair a pre-action confirm modal with a post-action undo toast whose Undo may itself need confirmation for big operations.

## Task

Implement admindash's flow: deleting a bookmark opens a confirm modal; confirming removes it and shows an undo toast for 6 seconds; clicking Undo restores it — but Undo for a folder delete (with children) asks 'are you sure?' in a second modal first.

## Starter

```jsx
function BookmarkManager() {
  const [pendingDelete, setPendingDelete] = useState(null);
  const [toast, setToast] = useState(null); // { node, parentId, index }
  // TODO: confirm flow, delete + toast w/ timeout, undo (with confirm for folders)
  return <div />;
}
```

## Hints

- Undo needs the removed node AND its original parent + index to restore position.
- The toast timeout id belongs in a ref/effect cleanup so a new toast resets the clock.
- Folder-vs-link decides whether Undo confirms — read it from the deleted node's kind.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


