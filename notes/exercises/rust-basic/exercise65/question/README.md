# Exercise 65 — Threads and channels

**Track A · 65**

## Goal

Threads run in parallel; channels move values between them. Ownership makes this safe: a value sent down a channel is moved, so only one thread can hold it.

## Your task

- Spawn two threads, each computing a partial sum, and send the results back over an `mpsc` channel.
- Print the combined total.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints `total: 55` (the sum of 1..=10).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
