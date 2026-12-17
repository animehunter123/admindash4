
# 067 — ThreadPoolExecutor Errands

## Concept

concurrent.futures.ThreadPoolExecutor.map runs a function across items in threads and returns results in order.

## Task

Simulate fetching five pages (a function that sleeps a random tenth of a second and returns a fake size), fetch them with a pool of three workers, and print total time versus the sum of the sleeps to show the overlap.

## Starter

```python
import time
from concurrent.futures import ThreadPoolExecutor
def fetch(name):
    time.sleep(0.1); return len(name)
# TODO: run fetch over 5 names in a pool and time it
```

## Hints

- Use the executor as a context manager: with ThreadPoolExecutor(3) as ex:
- list(ex.map(fetch, names)) waits for all results, in input order.
- Time with time.perf_counter() around the pool block.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


