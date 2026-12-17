
# TypeScript 025 - Capstone: Typed admindash Client

> Track: TypeScript · Exercise 25 of 25 · Hints only - no solutions.

## Concept

Assemble the track: interfaces for Node/Widget/Prefs, utility-derived create/patch types, a generic api client, discriminated render logic, DOM + drag-drop handlers - all strict, no any.

## Task

In one file: re-declare the core interfaces; derive NewNode (Omit) and NodePatch (Partial<Pick<...>>); implement api<T> + get/post wrappers; a render(Node) discriminated-union fn; typed search-input and dragstart/drop handlers wired with addEventListener on queried elements (null-checked). Finish with a comment listing every utility type you used and where.

## Starter snippet

```typescript
// One strict .ts file. Sections:
// 1. models  2. utility-derived types  3. api client  4. render  5. DOM + dnd
// TODO
```

## Hints

- Compile with tsc --strict --lib dom --noEmit - that command passing is the finish line.
- If you reach for any, stop: unknown + a guard, or a generic, is the intended tool.

## Check yourself

tsc strict passes with zero any in your code (declare/stub boundaries excepted and commented).

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


