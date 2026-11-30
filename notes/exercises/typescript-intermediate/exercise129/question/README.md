# Exercise 129 — async/await: one by one, or all at once

**Track B · 129**

## Goal

Two awaits in a row wait twice as long as two awaits side by side. `Promise.all` is how you ask for everything at once.

## Your task

- Write `fakeFetch(name, ms)` returning a Promise that resolves after `ms` ms.
- Fetch three items sequentially (await each) and then with `Promise.all`; print both elapsed times.

## Run it

```bash
node main.js
```

## Check you got it right

`node main.js` prints the sequential run taking ~600ms and the parallel run ~300ms.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
