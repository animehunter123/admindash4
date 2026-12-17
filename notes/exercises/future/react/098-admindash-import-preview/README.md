
# 098 — Import Preview: Diff Before You Commit

## Concept

A safe import parses input into a preview model (adds/updates/skips), renders the diff, and only mutates state on explicit confirm.

## Task

Build an admindash3-style import tool: paste JSON of bookmarks, parse it (with an error state for invalid JSON), preview how many links would be added vs skipped as duplicates (same url+tree), and only on Confirm merge them into tree state.

## Starter

```jsx
function ImportTool({ existingUrls, onImport }) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState(null);
  // TODO: parse+classify on 'Preview'; confirm calls onImport(preview.adds)
  return <div />;
}
```

## Hints

- JSON.parse in try/catch — invalid input is a state, not a crash.
- Duplicate = url already in existingUrls (a Set makes this O(1) per item).
- Preview derives from text; Confirm is the only path that mutates anything.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


