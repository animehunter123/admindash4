
# 049 — After the Dust Settles

## Concept

hx-on::after-request runs a handler after an element's htmx request completes, which suits cleanup like resetting a form or refocusing a field.

## Task

Build a quick-add task form that POSTs to /tasks and, after each successful request, clears its own input and puts the cursor back in it using hx-on::after-request — so a fast typist can add ten tasks without touching the mouse.

## Starter

```html
<form hx-post='/tasks' hx-target='#task-list' hx-swap='beforeend'>
<input name='title' placeholder='New task…'><button>Add</button></form>
<ul id='task-list'></ul>
```

## Hints

- The event name uses the double-colon syntax because it is an htmx lifecycle event, not a DOM event.
- Inside the handler, 'this' is the form, so this.reset() plus a focus call on the input is the whole trick.
- after-request fires for failures too; peeking at the event detail lets you reset only on success.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


