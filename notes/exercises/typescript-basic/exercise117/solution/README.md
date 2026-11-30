# Exercise 117 — Destructuring and spread (solution)

**Track B · 117**

## How it works

Destructuring `const { title, port } = config` binds each named field to a variable — it is pattern matching for objects. Spread `{ ...config, port: 8080 }` copies every field into a fresh object, then overwrites `port`: the original is untouched. That copy-not-mutate habit is what makes state updates predictable — the frontend re-renders because it got a new object, not because an old one changed silently.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
