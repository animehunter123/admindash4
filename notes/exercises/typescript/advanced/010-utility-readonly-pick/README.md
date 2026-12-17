
# TypeScript 010 - Utility Types: Readonly & Pick

> Track: TypeScript · Exercise 10 of 25 · Hints only - no solutions.

## Concept

Readonly<T> makes all properties readonly (shallow); Pick<T, K> builds a type from selected keys only - ideal for list-row projections of a big record (show title+url, hide internals).

## Task

Given interface NodeRecord { id, title, url, tags, createdBy, internalNotes }: define type NodeRow = Pick<NodeRecord, "id" | "title" | "url">, type FrozenPrefs = Readonly<Prefs> (re-declare Prefs), a fn taking NodeRow, and a fn returning Readonly<NodeRecord>. Comment what Readonly does NOT freeze.

## Starter snippet

```typescript
interface NodeRecord { id: number; title: string; url: string; tags: string[]; createdBy: string; internalNotes: string }
// TODO
```

## Hints

- Pick keys must exist on T - a typo key is a compile error (try one in a comment).
- Readonly arrays have their own form: Readonly<T[]> / readonly T[].

## Check yourself

NodeRow exposes exactly three fields; frozen value rejects assignment at compile time.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


