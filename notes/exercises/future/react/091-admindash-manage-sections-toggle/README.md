
# 091 — Manage: Sections On and Off

## Concept

A settings page edits site config via controlled checkboxes whose state lifts to a config object saved as a whole.

## Task

Build a Manage 'Page & sections' panel: checkboxes toggle homepage sections (Board, Widgets, ButtonBoard) in a config state object, a live preview line summarizes what the homepage will show, and Save (fake) persists the whole config at once.

## Starter

```jsx
function ManageSections({ initialConfig }) {
  const [config, setConfig] = useState(initialConfig); // { board: true, widgets: true, buttonBoard: false }
  // TODO: checkbox per section bound to config; preview summary; save button
  return <section />;
}
```

## Hints

- One toggle handler keyed by section name, like the generic form handler.
- The preview is derived from config — never stored separately.
- ButtonBoard unchecked-by-default mirrors the real admindash preference.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


