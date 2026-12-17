
# 068 — Locks, Queues and One Shared Till

## Concept

threading.Lock prevents interleaved updates to shared state; queue.Queue hands work items safely between threads.

## Task

Have ten threads each add 1 to a shared counter 1000 times under a Lock (final answer must be exactly 10000), then use a Queue to pass five jobs to a single worker thread that records results.

## Starter

```python
import threading, queue
counter = 0
lock = threading.Lock()
# TODO: threaded increments, then a queue-fed worker
print(counter)
```

## Hints

- Wrap only the increment in 'with lock:' — small critical sections are best.
- Start threads, then join them all before printing the counter.
- queue.Queue with .put()/.get() and a sentinel or task_done() ends the worker cleanly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


