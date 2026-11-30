# Exercise 117 — Destructuring and spread

**Track B · 117**

## Goal

Destructuring pulls fields out of objects in one line; spread copies them into a new object. Together they are how you update state without mutating it.

## Your task

- Destructure `{ title, port }` out of a `config` object and print both.
- Make a copy of `config` with `port` changed to 8080 using spread — and prove the original is unchanged.

## Run it

```bash
node main.js
```

## Check you got it right

`node main.js` prints the original port 3000 and the copy's port 8080.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
