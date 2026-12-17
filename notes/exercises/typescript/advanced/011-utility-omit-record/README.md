
# TypeScript 011 - Utility Types: Omit & Record

> Track: TypeScript · Exercise 11 of 25 · Hints only - no solutions.

## Concept

Omit<T, K> is Pick's inverse (all except K - e.g. a create-payload without server id); Record<K, V> builds an object type from a key union - lookup tables, per-scope labels, tag counts.

## Task

Define type NewNode = Omit<NodeRecord, "id" | "createdBy"> (re-declare NodeRecord), type ScopeLabels = Record<Scope, string> with a complete literal, and type TagCounts = Record<string, number>. Write a fn counting tags into TagCounts.

## Starter snippet

```typescript
type Scope = "bookmarks" | "administrative" | "all";
// Re-declare NodeRecord from exercise 010 here.
// TODO: NewNode, ScopeLabels + literal, TagCounts + counter fn
```

## Hints

- Record with a union key REQUIRES every key - an incomplete literal errors.
- Compare Omit with a bad key vs Pick with a bad key - check and note the difference.

## Check yourself

ScopeLabels literal must have all three scopes; NewNode has no id.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


