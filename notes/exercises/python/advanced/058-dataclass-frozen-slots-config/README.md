
# 058 — Frozen, Slotted Dataclass Config

## Concept

@dataclass(frozen=True, slots=True) creates an immutable, memory-lean value object with no per-instance dict.

## Task

Model an app Config (host, port, debug) as a frozen slotted dataclass, show that changing a field raises an error, and show that adding a brand-new attribute is also refused.

## Starter

```python
from dataclasses import dataclass
# TODO: define Config with frozen=True and slots=True
cfg = Config('localhost', 8000, False)
print(cfg)
```

## Hints

- Pass both options in the decorator: @dataclass(frozen=True, slots=True).
- Frozen raises FrozenInstanceError on assignment; slots raises AttributeError for new attributes.
- Catch both errors in try/except blocks to demo them without crashing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


