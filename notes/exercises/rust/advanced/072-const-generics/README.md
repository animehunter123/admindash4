
# 072 — Const Generics: Sizes in Types

## Concept

Const generics parameterize types by values: struct Grid<T, const N: usize> gives stack arrays whose size is part of the type, checked at compile time.

## Task

Build a FixedBoard<T, const N: usize> wrapping [Option<T>; N] with put/get/count methods for a kanban board with a hard column limit, plus a transpose for a square Matrix<T, const N: usize> of numbers. Show in a test that a 3-board and a 4-board are different types.

## Starter

```rust
struct FixedBoard<T, const N: usize> { slots: [Option<T>; N] }
// TODO: new(), put(index, item), count()
// Tip: [None, None] style init needs care when T isn't Copy
```

## Hints

- std::array::from_fn(|_| None) initializes arrays without requiring T: Copy.
- Indexing panics like Vec indexing — decide if that's your contract and document it.
- Const parameters appear in the impl block too: impl<T, const N: usize> FixedBoard<T, N>.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


