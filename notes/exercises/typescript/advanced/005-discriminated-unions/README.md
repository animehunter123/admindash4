
# TypeScript 005 - Discriminated Unions

> Track: TypeScript · Exercise 5 of 25 · Hints only - no solutions.

## Concept

Unions whose members share a literal discriminant field (kind: "link") let TS narrow by checking that field - the compiler then knows the exact member and its fields. The typed way to model tree nodes and UI states.

## Task

Define type Node = { kind: "link"; title: string; url: string } | { kind: "folder"; name: string; children: Node[] } and function render(n: Node): string switching on n.kind, accessing url only in the link branch. Also model type LoadState = loading | { status: "ok"; items: string[] } | { status: "error"; message: string } with a handler fn.

## Starter snippet

```typescript
type Node =
  | { kind: "link"; title: string; url: string }
  | { kind: "folder"; name: string; children: Node[] };
// TODO: render + LoadState + handler
```

## Hints

- Inside case "link", n is narrowed - no optional chaining needed for url.
- Exhaustiveness: assign the narrowed value to a never variable in default to get compile errors when a variant is added.

## Check yourself

Both switches compile with member-specific fields accessed safely.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


