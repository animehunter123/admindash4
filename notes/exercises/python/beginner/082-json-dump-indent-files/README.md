
# 082 — Pretty JSON to a File

## Concept

json.dump(obj, file, indent=2) writes readable JSON; json.load(file) reads it back as Python objects.

## Task

Save a settings dict for a game (player, level, muted, high scores list) to settings.json with indent=2, read it back, and print the player's level from the loaded data.

## Starter

```python
import json
settings = {'player': 'Ada', 'level': 3, 'muted': False, 'scores': [10, 25]}
# TODO: dump to settings.json, load it back, print the level
print(settings)
```

## Hints

- Open the file in a with block and pass the file object to json.dump.
- json.load returns plain dicts/lists — access with ['level'].
- indent=2 only affects how pretty the file looks, not the data.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


