
# 051 — Channels: Don't Share, Send

## Concept

std::sync::mpsc channels transfer ownership through messages: multiple producers (clone the Sender), one receiver, iteration ends when all senders drop.

## Task

Run a sandwich kitchen: three producer threads each send five order-ready messages with their station name, main collects exactly all of them by iterating the receiver, and the count proves the channel closed on its own. No sleeps allowed to 'wait for messages'.

## Starter

```rust
use std::{sync::mpsc, thread};
fn kitchen() -> Vec<String> {
    let (tx, rx) = mpsc::channel();
    // TODO: clone tx per station, spawn, drop the original, iterate rx
    todo!()
}
```

## Hints

- for msg in rx iterates until every Sender is dropped — including the original tx.
- tx.clone() gives each producer its own handle to the same channel.
- send() moves the value; if you need it afterwards, clone before sending.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


