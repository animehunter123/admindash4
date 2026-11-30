# Exercise 129 — async/await: one by one, or all at once (solution)

**Track B · 129**

## How it works

An `async` function always returns a Promise; `await` pauses that function until the Promise settles. Awaiting inside a loop runs the requests one after another — the total time is the sum. `Promise.all([a, b, c])` starts all three, then awaits the slowest — the total is the maximum. The dashboard fetches its widgets in parallel for exactly this reason; sequential is only right when one request needs the previous answer.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
