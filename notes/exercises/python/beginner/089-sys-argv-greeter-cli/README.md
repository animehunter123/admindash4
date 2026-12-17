
# 089 — A Greeter with sys.argv

## Concept

sys.argv is the list of command-line arguments: argv[0] is the script name and the rest are the user's words.

## Task

Write a greeter script that prints 'Hello, <name>!' using the first argument if one is given and 'Hello, stranger!' otherwise, and test it from the terminal both ways.

## Starter

```python
import sys
args = sys.argv[1:]
# TODO: greet args[0] if present, else greet a stranger
print('argv demo:', args)
```

## Hints

- Check len(args) before touching args[0].
- Run it as: python3 greeter.py Ada — and again with no name.
- sys.argv itself is never empty; argv[0] is the script path.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


