
# 027 — Click, Typed

## Concept

Typing event handler parameters with built-in event types such as MouseEvent.

## Task

A big red button counts its own clicks. Write a click handler whose parameter is properly typed, attach it with addEventListener, and increment a counter inside it.

## Starter

```typescript
let clicks = 0;
// TODO: type the event parameter
function handleClick(event) {
  clicks++;
}
document.querySelector('#big-red')?.addEventListener('click', handleClick);
```

## Hints

- DOM click handlers receive a MouseEvent in the browser.
- Annotating the parameter lets the compiler check every property you read.
- If you attach the handler inline, TypeScript often infers the event type for you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


