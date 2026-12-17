
# 079 — The Node Editor Dialog

## Concept

An edit dialog is a controlled form initialized from the selected item, validating, then lifting the saved result up via callback.

## Task

Build the bookmark edit dialog: opened with a node (or null for 'add'), it edits title/url/tags (comma-joined in one field, split on save), refuses an empty title or a link without an http(s) URL, and calls onSave(node) or onClose without changes.

## Starter

```jsx
function NodeEditor({ node, onSave, onClose }) {
  const [form, setForm] = useState({ title: node?.title ?? '', url: node?.url ?? '', tags: (node?.tags ?? []).join(', ') });
  // TODO: validation, save splitting tags, cancel
  return <div role="dialog" />;
}
```

## Hints

- Initialize form state FROM the node prop — and key the dialog by node.id so switching nodes resets it.
- Tags: split(',').map(trim).filter(Boolean) on save.
- Render null when closed, or mount/unmount from the parent — pick one and be consistent.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


