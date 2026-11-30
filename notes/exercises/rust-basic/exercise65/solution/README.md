# Exercise 65 — Threads and channels (solution)

**Track A · 65**

## How it works

`thread::spawn` takes a closure and returns a `JoinHandle`; `join()` waits for the thread and returns its result. `mpsc::channel()` makes a sender/receiver pair — multiple producers, single consumer. `tx.clone()` gives a second sender; the original `tx` must be dropped or the receiver waits forever. Sending moves the value into the channel, so the borrow checker guarantees no two threads touch the same data at once.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
