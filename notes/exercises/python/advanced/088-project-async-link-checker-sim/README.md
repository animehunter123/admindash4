
# 088 — Project: Async Link Checker (Simulated)

## Concept

asyncio with a semaphore models a polite concurrent link checker: many checks in flight, few at a time, each with a timeout.

## Task

Simulate checking 12 bookmark URLs: an async fake_fetch sleeps a random short time and occasionally 'fails', a semaphore limits concurrency to 3, wait_for enforces a timeout, and the final report lists each URL as ok, failed or timed out — no real network allowed.

## Starter

```python
import asyncio, random
urls = [f'https://example.com/{i}' for i in range(12)]
async def fake_fetch(url):
    await asyncio.sleep(random.uniform(0.05, 0.4)); return 200
# TODO: check_all with semaphore + timeout; print report
```

## Hints

- Make fake_fetch raise for a couple of chosen URLs so failure paths are exercised.
- gather(..., return_exceptions=True) collects failures instead of canceling siblings.
- Keep the semaphore shared across all check tasks, created inside the async function.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


