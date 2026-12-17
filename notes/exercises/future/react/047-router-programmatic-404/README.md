
# 047 — useNavigate and the 404 Catch-All

## Concept

useNavigate navigates imperatively (after form submits etc.); a path='*' route catches unknown URLs.

## Task

After a 'create bookmark' form succeeds, navigate programmatically to the new bookmark's detail page; also add a catch-all 404 route with a friendly page and a link home, and prove mistyped URLs land there.

## Starter

```jsx
import { useNavigate } from 'react-router-dom';
function CreateBookmark() {
  const navigate = useNavigate();
  // TODO: on success navigate(`/bookmarks/${newId}`)
  return <form>{/* ... */}</form>;
}
// Routes need a path='*' element for NotFound
```

## Hints

- navigate() can take a path string or a delta like navigate(-1) for back.
- The '*' route must be last among siblings — it matches anything unmatched.
- replace: true in navigate options keeps the form out of history.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


