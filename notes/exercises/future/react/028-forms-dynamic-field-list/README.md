
# 028 — The Ever-Growing Guest List

## Concept

Dynamic form rows are a state array of field objects with stable ids; add/remove/edit operations map over it.

## Task

A party RSVP form collects any number of guests: rows can be added, removed (never below one), and edited, each row keyed by a stable id so removing the middle row does not scramble the others' values.

## Starter

```jsx
function GuestListForm() {
  const [guests, setGuests] = useState([{ id: 1, name: '' }]);
  // TODO: addGuest, removeGuest(id), updateGuest(id, name)
  return <form>{guests.map(g => <div key={g.id}>{/* input */}</div>)}</form>;
}
```

## Hints

- Key by guest.id, never by array index — index keys corrupt state on removal.
- updateGuest maps and spreads only the matching guest.
- Keep a nextId ref/counter outside the rows themselves.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


