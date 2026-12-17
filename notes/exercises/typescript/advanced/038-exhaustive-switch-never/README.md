
# 038 — The never Tripwire

## Concept

Assigning the narrowed remainder to a never parameter in a switch default turns a missed union case into a compile error.

## Task

Write renderNode(node: TreeNode) switching over a 3-member discriminated union with an assertNever default, then temporarily add a 4th member in a comment-block experiment and describe the error it triggers.

## Starter

```typescript
type TreeNode = { kind: 'link'; url: string } | { kind: 'folder'; children: TreeNode[] } | { kind: 'header'; label: string };
function assertNever(x: never): never { throw new Error(String(x)); }
```

## Hints

- Each case must narrow fully; a case that falls through poisons the default's type.
- assertNever's parameter being never is the entire trick.
- Return types per branch must unify — string is a friendly choice here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


