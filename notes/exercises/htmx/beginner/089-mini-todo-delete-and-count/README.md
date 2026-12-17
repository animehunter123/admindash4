
# 089 — Mini-Project: Todo, Delete and Count

## Concept

Deleting a todo while keeping a header counter honest combines row deletion with an out-of-band update to the count in the same response.

## Task

Mini-project, part three: add a delete button per todo that confirms, POSTs to the todo's delete endpoint and removes the item — while the '3 remaining' counter in the header updates from the very same response. If your counter needs a second request, the OOB lesson has not landed yet.

## Starter

```html
<header>Todos — <span id='todo-count'>3</span> remaining</header>
<ul id='todo-list'><li id='todo-5'>Water the code <button>Delete</button></li></ul>
```

## Hints

- The main swap handles the row; the counter rides along as an OOB element in the response.
- Confirm belongs on the delete button, as established — dragons and todos alike.
- Test the last-item case: deleting down to zero is where counters and empty states both get honest.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


