
# TypeScript 002 - Interfaces vs Type Aliases

> Track: TypeScript · Exercise 2 of 25 · Hints only - no solutions.

## Concept

interface describes object shapes (extendable, declaration-merged); type aliases can name any type (unions, tuples, mapped results). admindash4 data shapes (Node, Widget, User) are interfaces; unions of them are types.

## Task

Define interface Bookmark { id: number; title: string; url: string } and interface Folder { id: number; name: string; children: Node[] } with type Node = Bookmark | Folder. Write a function taking a Bookmark. Add an interface extending Bookmark with tags: string[].

## Starter snippet

```typescript
interface Bookmark { id: number; title: string; url: string }
// TODO: Folder, Node union, extended interface, a fn
```

## Hints

- Recursive Node works because Folder references the alias being defined.
- interface extends vs type intersection (&) - note one difference you find.

## Check yourself

Types compile; a Node value of each kind is accepted where Node is expected.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


