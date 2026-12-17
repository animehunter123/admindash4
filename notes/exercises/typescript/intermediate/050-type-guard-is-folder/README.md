
# 050 — The Bouncer Checks IDs

## Concept

User-defined type guards with the is return-type predicate.

## Task

Write isFolder(n: Node): n is Folder for the tree union and use it inside a filter over mixed nodes so the result is Folder[] with children accessible, no assertion in sight.

## Starter

```typescript
type Folder = { type: 'folder'; name: string; children: Node[] };
type Link = { type: 'link'; name: string; url: string };
type Node = Folder | Link;
// TODO: isFolder guard, then nodes.filter(isFolder)
```

## Hints

- The return type is a predicate: parameterName is Folder.
- Inside the guard, a plain boolean check on the discriminant does the runtime work.
- filter with a guard predicate narrows the resulting array's element type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


