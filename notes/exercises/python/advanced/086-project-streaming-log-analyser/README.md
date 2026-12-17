
# 086 — Project: Streaming Log Analyzer

## Concept

Processing a file as a generator pipeline keeps memory flat no matter how large the log grows.

## Task

Write generator functions that lazily read a log file line by line, parse each line into (level, message) with a compiled regex, filter to errors only, and count them by message — then show the pipeline works on a file you generate with 10,000 lines without ever building a list of all lines.

## Starter

```python
import re
from collections import Counter
LINE = re.compile(r'(?P<level>\w+) (?P<msg>.*)')
# TODO: read_lines, parse, errors_only generators; count errors
print('pipeline ready')
```

## Hints

- Each stage is a generator function taking an iterable and yielding transformed items.
- Iterating an open file object already streams lines — do not .read() it.
- Feed the final generator straight into Counter.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


