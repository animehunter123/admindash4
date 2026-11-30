# Exercise 120 — Timers: a ticking clock

**Track B · 120**

## Goal

Timers run code later. `setInterval` repeats; `clearInterval` stops it — and forgetting to stop it is the classic leak.

## Your task

- Tick every second with `setInterval`, printing `tick 1`, `tick 2`, `tick 3`.
- Stop the timer after the third tick with `clearInterval`.

## Run it

```bash
node main.js
```

## Check you got it right

`node main.js` prints exactly three ticks, one second apart, then exits.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
