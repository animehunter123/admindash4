# Exercise 120 — Timers: a ticking clock (solution)

**Track B · 120**

## How it works

`setInterval(fn, 1000)` calls `fn` every 1000 ms and returns a timer id; `clearInterval(id)` cancels it. The callback closes over the counter variable — the same closure-capture idea as Rust exercise 61, with the timer holding the closure alive. A timer that is never cleared keeps the process (or the page) alive and keeps firing: always keep the id, and always have a stop condition.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
