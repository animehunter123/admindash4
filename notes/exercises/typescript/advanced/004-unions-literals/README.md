
# TypeScript 004 - Union & Literal Types

> Track: TypeScript · Exercise 4 of 25 · Hints only - no solutions.

## Concept

A union A | B is one of several types; literal types ("bookmarks" | "administrative") restrict strings to exact values - perfect for scopes, themes, and sort modes in admindash4.

## Task

Define type Scope = "bookmarks" | "administrative" | "all", type Theme = "light" | "dark" | "system", a variable of each, and function scopeLabel(s: Scope): string with a switch. Try an invalid literal in a comment.

## Starter snippet

```typescript
type Scope = "bookmarks" | "administrative" | "all";
// TODO
```

## Hints

- Literal unions give autocomplete and reject typos - that is the point.
- A plain string variable is not assignable to Scope without narrowing.

## Check yourself

scopeLabel covers all cases; invalid literal is correctly identified as an error.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


