
# 087 — Mini-Project: Todo, Add Slice

## Concept

A fragment-based todo app adds items by POSTing a form and appending the returned item fragment with beforeend, resetting the form after success.

## Task

Mini-project, part one: build the add half of a todo app — a form that POSTs to /todos, appends each new todo as a list item, and clears itself ready for the next entry. The list starts with one server-rendered example todo so the pattern has company.

## Starter

```html
<form hx-post='/todos'><input name='title' placeholder='Water the code…'><button>Add</button></form>
<ul id='todo-list'><li>Existing todo, rendered by the server</li></ul>
```

## Hints

- The form targets the list with the append swap; the response is a single li fragment.
- Form reset belongs to the after-request pattern, and only on success.
- Keep the returned li's markup identical in shape to the server-rendered one — consistency is what later parts rely on.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


