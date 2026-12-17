
# 082 — argparse Subcommands: One Tool, Three Verbs

## Concept

add_subparsers() gives a CLI verb-style subcommands, each with its own arguments and a handler chosen via set_defaults(func=...).

## Task

Build a notes CLI with subcommands add (text), list, and clear, storing notes in a JSON file, and dispatch to small handler functions; --help should work at both the top level and per verb.

## Starter

```python
import argparse
parser = argparse.ArgumentParser(prog='notes')
subs = parser.add_subparsers(dest='cmd')
# TODO: add/list/clear subparsers, handlers, dispatch
print(parser.format_help())
```

## Hints

- Each subparser gets its own add_argument calls and set_defaults(func=handler).
- Call args.func(args) after parse_args() — and handle cmd being None.
- Test with --help, add --help, and a real add/list round trip.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


