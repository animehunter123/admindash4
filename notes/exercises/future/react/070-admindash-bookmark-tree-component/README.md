
# 070 — The Recursive Bookmark Tree

## Concept

A tree renders via a component that renders itself for children — recursion in JSX mirrors recursion in the data.

## Task

Build a TreeNode component rendering admindash's bookmark data (folders contain nodes; links are leaves with URLs): folders show a disclosure caret, links show title + host, and nesting depth indents via CSS.

## Starter

```jsx
// node: { id, kind: 'folder'|'link', title, url?, children? }
function TreeNode({ node, depth }) {
  // TODO: link -> <a>; folder -> title + children.map(<TreeNode depth+1>)
  return <li />;
}
```

## Hints

- The component calls itself for children — base case is the link (or empty folder).
- key={child.id} on every recursive render.
- Depth drives paddingLeft; data stays untouched.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


