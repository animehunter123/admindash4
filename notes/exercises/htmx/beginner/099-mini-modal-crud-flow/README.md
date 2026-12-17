
# 099 — Mini-Project: Modal CRUD Flow

## Concept

Modal CRUD ties the container pattern, a form inside the modal, server-driven closing via OOB or retargeting, and a list update into one complete create-and-edit flow.

## Task

Mini-project: build a bookmarks manager: a list, an 'Add bookmark' button that loads a form into a modal container from /bookmarks/new, and a form whose POST adds the bookmark to the list and closes the modal in the same response. Then make each row's Edit button load /bookmarks/{id}/edit into the same container. One container, every occasion.

## Starter

```html
<button hx-get='/bookmarks/new' hx-target='#modal-box'>Add bookmark</button>
<ul id='bookmark-list'><li>Rust Book</li></ul>
<div id='modal-box'></div>
```

## Hints

- Create and edit are the same shape: form fragment in, submit, list fragment plus a modal-closing side effect out.
- Closing on save can ride OOB (empty the container) — you have all the pieces; inventory them before writing.
- Validation errors should re-render the form inside the modal, not close it — decide which response shape signals which.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


