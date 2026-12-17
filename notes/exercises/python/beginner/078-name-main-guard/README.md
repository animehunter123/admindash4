
# 078 — The __main__ Guard

## Concept

Code under if __name__ == '__main__': runs only when the file is executed directly, not when it is imported.

## Task

Write a script with a reusable double(x) function and a demo print guarded by the __main__ check, then import the module from a second script and show the demo does not run on import.

## Starter

```python
def double(x):
    return x * 2
# TODO: add the __main__ guard with a demo print
print('module loaded')
```

## Hints

- The guard is exactly: if __name__ == '__main__':
- Move the demo print under the guard and delete the stray 'module loaded' print.
- Importing runs top-level code, so anything unguarded still runs.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


