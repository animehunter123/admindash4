
# 089 — Project: Config Loader with Dataclasses

## Concept

Layering defaults, a JSON file and environment variables into a validated dataclass is how real tools build configuration.

## Task

Write load_config() that builds an AppConfig dataclass from built-in defaults, overrides from an optional config.json, then overrides from APP_ environment variables, validating the port range in __post_init__ and printing the final config as a dict.

## Starter

```python
import json, os
from dataclasses import dataclass, asdict
@dataclass
class AppConfig:
    host: str = 'localhost'; port: int = 8000
# TODO: load_config layering defaults < file < env; print asdict result
```

## Hints

- Apply layers in order: construct defaults, update from file dict, then from os.environ.
- Environment values are strings — convert port with int().
- Filter file/env keys to known field names so typos do not crash the loader.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


