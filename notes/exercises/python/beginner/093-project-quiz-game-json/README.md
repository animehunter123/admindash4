
# 093 — Mini Project: Quiz Game from JSON

## Concept

Loading structured data from JSON and looping with input() and a score counter builds a complete quiz game.

## Task

Store three quiz questions (question, answer) in quiz.json, load them, ask each one, compare answers case-insensitively, and print the final score with a verdict line.

## Starter

```python
import json
questions = [{'question': 'Capital of France?', 'answer': 'Paris'}]
# TODO: save to quiz.json, load it, run the quiz, track score
print(questions)
```

## Hints

- Compare answer.strip().lower() with the stored answer lowercased.
- Keep score as an int you increment inside the loop.
- Write the JSON file in the script first so the project is self-contained.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


