
# 042 — URL Params: One Page, Many Bookmarks

## Concept

Route params (:id) are read with useParams, letting one detail component serve every item.

## Task

Add a /bookmarks/:id detail route: the list page links each bookmark to its detail URL, and the detail page reads the id, finds the bookmark in local data, and shows a 'not found' message for unknown ids.

## Starter

```jsx
import { useParams, Link } from 'react-router-dom';
function BookmarkDetail() {
  const { id } = useParams();
  // TODO: find bookmark by id; render or not-found
  return <div>{id}</div>;
}
```

## Hints

- Params are always strings — convert before comparing with numeric ids.
- Declare the route as path='bookmarks/:id' inside Routes.
- Not-found is a render branch, not a crash.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


