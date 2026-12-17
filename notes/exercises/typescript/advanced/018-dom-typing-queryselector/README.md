
# TypeScript 018 - DOM Typing: querySelector & Elements

> Track: TypeScript · Exercise 18 of 25 · Hints only - no solutions.

## Concept

DOM lib types are specific: querySelector returns Element | null, but the generic form querySelector<HTMLInputElement>(".q") narrows to the element type. Unchecked as casts bypass the safety you are here to learn.

## Task

Write code: get a search input via querySelector<HTMLInputElement>, read its value after a null check; get a form via querySelector<HTMLFormElement>; and in a comment explain what plain querySelector returns and why .value fails on it.

## Starter snippet

```typescript
const input = document.querySelector<HTMLInputElement>("input[name=q]");
// TODO: null check + value; form lookup  (tsc --lib dom)
```

## Hints

- Always null-check first - strict mode enforces it.
- Generic querySelector is an assertion by you; a wrong selector still yields null at runtime - note it.

## Check yourself

Code compiles under strict + dom lib and reads .value safely.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


