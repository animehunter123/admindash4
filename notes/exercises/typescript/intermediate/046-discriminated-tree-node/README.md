
# 046 — Folders, Links, and Nothing Else

## Concept

Discriminated unions for recursive tree node kinds.

## Task

Rebuild the admindash4 tree as Node = Folder | Link where Folder has children and Link has url, then write countLinks(n: Node): number recursively — folders contribute their children's counts, links contribute one.

## Starter

```typescript
type Folder = { type: 'folder'; name: string; children: Node[] };
type Link = { type: 'link'; name: string; url: string };
type Node = Folder | Link;
// TODO: countLinks
```

## Hints

- The recursive reference goes through the union name Node.
- Narrow on n.type before touching children or url.
- Reduce or a plain loop both work; the narrowing is the lesson.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


