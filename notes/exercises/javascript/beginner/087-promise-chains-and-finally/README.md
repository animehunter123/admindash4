
# 087 — Promise Chains and finally

## Concept

Each .then returns a new promise carrying the previous return value; .finally runs either way.

## Task

Chain a three-step smoothie promise: start with 'fruit', then add '-blended', then add '-served', logging each transformation, and use .finally to log 'cleanup' no matter what. Then make step two sometimes reject and watch the chain skip to .catch.

## Starter

```javascript
const start = Promise.resolve('fruit');
// TODO: chain two .then steps transforming the string
// TODO: add .catch and .finally
```

## Hints

- Whatever a .then callback returns becomes the next step's input.
- A rejection skips every following .then until a .catch catches it.
- finally's callback receives no value — it is for cleanup, not data.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


