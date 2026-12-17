
# TypeScript 008 - Generic Interfaces & Constraints

> Track: TypeScript · Exercise 8 of 25 · Hints only - no solutions.

## Concept

Interfaces can be generic (Page<T>), and constraints (T extends { id: number }) require a minimum shape - combining the Rust-trait-bound idea with TS structural typing.

## Task

Define interface Page<T> { items: T[]; total: number; page: number }, function ids<T extends { id: number }>(items: T[]): number[], and interface ApiResult<T> { ok: boolean; data?: T; error?: string }. Use Page<Bookmark> and ids on bookmarks.

## Starter snippet

```typescript
interface Page<T> { items: T[]; total: number; page: number }
// TODO
```

## Hints

- extends in generics is a constraint, not inheritance.
- Optional data/error on ApiResult is loose - note how a discriminated union (exercise 005) would be stricter.

## Check yourself

ids works for any {id} type and rejects types without id (state that in a comment).

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


