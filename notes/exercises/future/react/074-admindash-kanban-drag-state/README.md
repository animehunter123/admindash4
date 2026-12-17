
# 074 — Dragging Cards Between Columns

## Concept

HTML5 drag events (dragStart/over/drop) plus state updates implement card moves; the drop computes source and target from data, not DOM scraping.

## Task

Add drag-and-drop to the kanban board: dragging a card highlights valid columns on dragover, dropping moves the card to the end of the target column (or between cards as a stretch goal), using dataTransfer to carry the card id.

## Starter

```jsx
function KanbanBoard() {
  const [dragId, setDragId] = useState(null);
  // TODO: onDragStart set id; column onDragOver preventDefault; onDrop move card
  return <div className="board" />;
}
```

## Hints

- drop never fires unless dragover is preventDefaulted — the classic gotcha.
- Moving = remove from source column + insert into target, in one setColumns.
- Track the dragged id in state or dataTransfer — both work; state is easier to style with.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


