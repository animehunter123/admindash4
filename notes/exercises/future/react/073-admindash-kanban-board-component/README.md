
# 073 — Kanban Columns and Cards

## Concept

A board renders columns from nested state (board -> columns -> cards), each level a component receiving its slice plus callbacks.

## Task

Build a Kanban board component from state shaped { columns: [{ id, title, cards: [{ id, text }] }] }: render columns side by side, cards stacked, with add-card per column and delete-card buttons, all state in the board component.

## Starter

```jsx
function KanbanBoard() {
  const [columns, setColumns] = useState(initialColumns);
  // TODO: addCard(columnId, text), removeCard(columnId, cardId) — immutable updates
  return <div className="board">{columns.map(c => <Column key={c.id} column={c} />)}</div>;
}
```

## Hints

- Update one column by mapping columns and spreading only the changed one.
- Card ids must be unique across the whole board, not per column.
- Column and Card as separate components keep the board readable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


