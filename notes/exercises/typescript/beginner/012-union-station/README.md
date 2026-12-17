
# 012 — Union Station

## Concept

Union types allow a value to be one of several types, separated by a pipe.

## Task

A train ticket id is sometimes a number and sometimes a string code. Declare a ticket id variable with a union type, assign it each form in turn, and declare a second variable that accepts string or boolean for a platform sign.

## Starter

```typescript
// TODO: give ticketId a union type
let ticketId = 1042;
ticketId = 'EXP-1042';
// TODO: declare a sign variable accepting string or boolean
```

## Hints

- Union members are separated by the pipe character.
- A union is not any — only the listed types are allowed.
- Assigning a third, unlisted type should produce an error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


