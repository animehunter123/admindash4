
# 072 — One Owner, No Locks

## Concept

An actor task owning the store, reached via mpsc messages with oneshot replies, replaces shared locks with message passing.

## Task

Spawn a task owning a Vec<Node> that answers Add and List commands sent over an mpsc channel (each carrying a oneshot sender for the reply), expose the sender as app state, and wire two handlers to it.

## Starter

```rust
enum Cmd { Add(Node, oneshot::Sender<u64>), List(oneshot::Sender<Vec<Node>>) }
// TODO: spawn loop, State<Sender<Cmd>> handlers
```

## Hints

- tokio::sync::{mpsc, oneshot} are the two channel types you need.
- Handlers await the oneshot receiver to get the actor's answer.
- No Mutex anywhere is the point — if one appears, redesign.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


