# Exercise 115 — Union types and type guards (solution)

**Track B · 115**

## How it works

A union type `string | number` means 'one of these'. TypeScript only lets you use what is safe for both members until you narrow it: `typeof id === "number"` is a guard, and inside that branch the type is just `number`. Guards are the typed version of checking before you act — the same instinct as matching on an enum in Rust.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
