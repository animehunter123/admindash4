
# 090 — Mini Project: The Snack Bar Menu Loop

## Concept

A while True loop with input(), if/elif dispatch and break builds a simple interactive CLI menu.

## Task

Build a snack-bar CLI that loops showing a menu (1 add snack, 2 list snacks, 3 quit), keeps snacks in a list, and only exits on option 3 — politely scolding any other choice.

## Starter

```python
snacks = []
while True:
    choice = input('1 add, 2 list, 3 quit: ')
    break  # TODO: replace with real dispatch; quit only on '3'
print(snacks)
```

## Hints

- input() returns a string, so compare choice == '3', not 3.
- Use if/elif/else inside the loop; break only in the quit branch.
- For option 1, ask a second input() for the snack name and append it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


