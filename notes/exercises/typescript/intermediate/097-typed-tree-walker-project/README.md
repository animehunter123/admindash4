
# 097 — Mini-Project: Walking the Tree, Typed

## Concept

Mini-project: recursive generics over a discriminated tree union with visitors.

## Task

Build walk(node, visitor: { folder?(f): void; link?(l): void }) traversing the Folder|Link tree depth-first, plus a findFirst(node, pred): Node | undefined built on it — the traversal every tree feature secretly wants to be.

## Starter

```typescript
type Folder = { type: 'folder'; name: string; children: Node[] };
type Link = { type: 'link'; name: string; url: string };
type Node = Folder | Link;
// TODO: walk(node: Node, v: { folder?: (f: Folder) => void; link?: (l: Link) => void })
```

## Hints

- Narrow on node.type, call the matching optional visitor with ?., then recurse for folders.
- findFirst can reuse walk with a captured variable and a found-flag.
- Depth-first order should match the visual order of the navbar tree.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


