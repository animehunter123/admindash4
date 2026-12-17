
# 087 — Glob Treasure Hunt

## Concept

Path.glob(pattern) finds files matching a pattern like '*.txt' without listing everything by hand.

## Task

Create a sandbox folder containing three .txt files, one .csv file and one .json file, then list only the .txt files sorted by name and count files of each extension.

## Starter

```python
from pathlib import Path
box = Path('sandbox')
box.mkdir(exist_ok=True)
# TODO: create the five files, then glob and count
print(list(box.iterdir()))
```

## Hints

- Create files quickly with (box / name).write_text('x') in a loop.
- sorted(box.glob('*.txt')) gives the text files by name.
- file.suffix gives the extension like '.txt' for counting.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


