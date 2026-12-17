
# 069 — asyncio.gather Tea Round

## Concept

asyncio.gather runs several coroutines concurrently and returns their results in order; asyncio.create_task schedules one immediately.

## Task

Write an async brew(drink, seconds) using asyncio.sleep, brew three drinks concurrently with gather, print the results in order, and show the total time is close to the slowest drink, not the sum.

## Starter

```python
import asyncio, time
async def brew(drink, secs):
    await asyncio.sleep(secs)
    return drink
# TODO: async main() gathering three brews; asyncio.run it
print('kettle on')
```

## Hints

- await asyncio.gather(brew('tea', 0.3), brew('coffee', 0.1), ...) inside main.
- asyncio.run(main()) is the entry point — no manual loop handling.
- Results come back in argument order, not finish order.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


