
# 095 — Mini-Project: The Bookmarks Tree Model

## Concept

A recursive discriminated union models a bookmarks tree where folders contain children and links carry URLs — the admindash data shape, fully typed.

## Task

Define TreeNode (link/folder/header) with ids and tags, write constructors link()/folder() helpers, and implement countLinks(node): number plus findNode(root, id): TreeNode | undefined recursively.

## Starter

```typescript
type TreeNode =
  | { kind: 'link'; id: number; title: string; url: string; tags: string[] }
  | { kind: 'folder'; id: number; title: string; children: TreeNode[] }
  | { kind: 'header'; id: number; title: string };
// TODO: constructors, countLinks, findNode
```

## Hints

- Folders recurse; links and headers are leaves — the switch writes itself.
- findNode returns the folder itself when its id matches, before descending.
- Build a sample tree fixture and reuse it across the remaining mini-project exercises.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


