
# 079 — tsc Treasure Hunt

## Concept

Running tsc reports every type error with file and line before any JavaScript is emitted.

## Task

Imagine running tsc on the starter: it contains one error of each flavor — a wrong argument type, a missing property, and a null misuse. Find and fix all three, noting the order you would tackle compiler errors in a real project.

## Starter

```typescript
function add(a: number, b: number) { return a + b; }
add('1', 2);
interface Cup { size: number; }
let cup: Cup = {};
let s: string | null = null; s.length;
```

## Hints

- Fix errors top-down; early errors often cause later phantom ones.
- Each message names the expected and actual types — read both.
- tsc --noEmit checks without writing files, handy while hunting.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


