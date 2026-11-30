# Exercise 31 — Arrays (solution)

**Track B · 31**

## How it works

`string[]` is an array of strings. `.filter` keeps items
that pass a test, `.map` transforms each item, `.forEach` does
something per item. The argument is an arrow function; the
original array is never changed — each method returns a *new*
array. Chaining them (`filter(...).map(...)`) reads like a
sentence. This is the same pipeline as Rust's iterators
(exercise A06) — the ideas transfer, only the spelling changes.
admindash4's `search.ts` filters the search index this way.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
