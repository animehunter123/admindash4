
# 066 — Pad the Receipt

## Concept

padStart()/padEnd() stretch a string to a target length, and repeat() duplicates a string.

## Task

Print a tiny receipt: item names padded on the right to 12 characters, prices (as strings) padded on the left to 6, and a divider line made by repeating '-' 20 times.

## Starter

```javascript
const items = [['Tea', '3.50'], ['Cake', '4.25']];
// TODO: print each line with padded name and price
// TODO: print a divider using repeat
```

## Hints

- padStart/padEnd work on strings — convert numbers with String() or toString() first.
- The number you pass is the total final length, not how many characters to add.
- If the string is already longer than the target, padding does nothing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


