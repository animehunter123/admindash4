
# TypeScript 012 - Utility Types: Exclude & Extract

> Track: TypeScript · Exercise 12 of 25 · Hints only - no solutions.

## Concept

Exclude<U, X> removes union members assignable to X; Extract<U, X> keeps only those. They operate on unions - filtering event kinds, node kinds, or scopes.

## Task

Given type EventKind = "click" | "dragstart" | "dragend" | "drop" | "keydown", define type DragEvents = Extract<EventKind, "dragstart" | "dragend" | "drop"> and type NonDrag = Exclude<EventKind, DragEvents>. Also type LinkNode = Extract<Node, { kind: "link" }> reusing the discriminated Node (re-declare it), with a fn taking LinkNode.

## Starter snippet

```typescript
type EventKind = "click" | "dragstart" | "dragend" | "drop" | "keydown";
// TODO
```

## Hints

- Extract by shape ({kind:"link"}) works because discriminated members are assignable to that shape.
- Exclude distributes over each union member one by one.

## Check yourself

DragEvents has exactly 3 members; LinkNode fn accepts only link nodes.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


