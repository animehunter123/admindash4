
# 054 — Talking Back with generator.send()

## Concept

A value passed to generator.send(x) becomes the result of the yield expression inside the generator.

## Task

Build an accumulator generator that yields its running total and accepts numbers via send() to add to it, drive it through a short scripted conversation, and close it cleanly.

## Starter

```python
def accumulator():
    total = 0
    while True:
        sent = yield total
        total += sent or 0
# TODO: prime it, send 5, send 7, print the totals
```

## Hints

- Prime a send-generator with next(gen) before the first real send.
- Each send returns the next yielded total.
- Watch the starter: the first yield happens before any number is added.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


