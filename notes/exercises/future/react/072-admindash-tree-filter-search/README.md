
# 072 — Filtering the Tree Keeps Ancestors

## Concept

Tree search keeps a node if it matches OR any descendant matches, auto-expanding the path to every hit.

## Task

Add a filter box to the bookmark tree: typing shows only matching links plus the ancestor folders leading to them (folders with no matching descendants vanish), with matches highlighted and ancestors forced open while filtering.

## Starter

```jsx
function filterTree(nodes, q) {
  // TODO: recursive filter returning pruned nodes (link matches, or folder with kept children)
  return [];
}
// Component: query state; filtered roots; render forced-open while q non-empty
```

## Hints

- Post-order: filter children first, then decide the folder's fate by its kept children.
- A folder whose own title matches might keep ALL its children — decide and document your rule.
- While a query is active, ignore openIds and render expanded.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


