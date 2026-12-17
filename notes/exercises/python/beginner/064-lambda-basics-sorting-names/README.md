
# 064 — Tiny Lambdas, Big Opinions

## Concept

lambda params: expr creates a small anonymous function in one expression.

## Task

Create a lambda that doubles a number and one that returns the last letter of a word, print results from both, then sort a list of words by their last letter using the second one as the key.

## Starter

```python
double = None  # TODO: replace with a lambda
words = ['banana', 'kiwi', 'plum']
# TODO: sort words by last letter using a lambda key
print(words)
```

## Hints

- lambda x: x * 2 is a complete function.
- For the key, lambda word: word[-1] extracts the sort value.
- Pass the lambda as key= to sorted(), not as the list to sort.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


