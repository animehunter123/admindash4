
# 073 — Reset, But Only on Success

## Concept

The after-request event's detail reports whether the request succeeded, so hx-on handlers can reset a form only when the server accepted it and keep the user's text when it did not.

## Task

Improve the quick-add task form: after a successful POST to /tasks it clears for the next entry, but after a failed request the typed title must stay put so the user can fix and retry. Write the conditional handler that tells the two outcomes apart.

## Starter

```html
<form hx-post='/tasks' hx-target='#task-list' hx-swap='beforeend'>
<input name='title'><button>Add</button></form>
<ul id='task-list'></ul>
```

## Hints

- The event object passed to hx-on handlers exposes detail, and detail carries a successful flag worth checking.
- An if statement inside the handler is fine — hx-on runs real JavaScript, just keep it short.
- Losing a user's typed text on a server error is the bug this pattern exists to prevent.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


