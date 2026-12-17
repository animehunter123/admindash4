
# 046 — Full Refresh, Server's Orders

## Concept

The HX-Refresh response header, set to true, forces a full page reload after an htmx request — the blunt instrument for when fragment surgery is not enough.

## Task

Build an admin 'Rebuild search index' button that POSTs to /admin/rebuild-index and expects HX-Refresh back, reloading the whole page to show fresh stats everywhere. Add a comment noting one situation where this beats updating five fragments individually.

## Starter

```html
<button hx-post='/admin/rebuild-index' hx-target='#rebuild-status'>Rebuild search index</button>
<span id='rebuild-status'></span>
```

## Hints

- HX-Refresh reloads unconditionally; treat it as the exception, not the default htmx style.
- The button still declares a target because a failure response may be a fragment instead of the header.
- Language-level note: this header pairs well with actions that invalidate the entire page's state.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


