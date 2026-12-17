
# 096 — Mini Project: Word Frequency Detective

## Concept

Reading a file, normalizing words, counting with a dict and sorting by count finds a text's favorite words.

## Task

Write a paragraph to a file, read it back, count each lowercase word with punctuation stripped, and print the top five words with counts in descending order.

## Starter

```python
from pathlib import Path
Path('story.txt').write_text('The cat, the hat. The cat sat!')
# TODO: read, normalise, count, print top 5
print('story written')
```

## Hints

- Lowercase everything, then strip punctuation from each word's edges.
- Reuse the counting pattern: counts[w] = counts.get(w, 0) + 1.
- Sort counts.items() by value with key=lambda pair: pair[1], reverse=True.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


