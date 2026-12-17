
# 084 — Mini-Project: Kanban Column

## Concept

Literal-union column names and a card interface model a simple board column.

## Task

Model one kanban column: cards have an id, a title, and an optional assignee; the column's status is a literal union of 'todo', 'doing', and 'done'. Write the types and a function counting cards in a column.

## Starter

```typescript
// TODO: define Card, Status, and Column types
// TODO: write countCards(column)
let boardColumn;
```

## Hints

- The column type pairs a Status with an array of Card.
- Ids from earlier exercises suggest a string | number union fits here.
- Counting is just a typed read of the array's length.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


