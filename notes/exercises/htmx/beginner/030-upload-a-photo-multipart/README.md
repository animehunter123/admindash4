
# 030 — Uploads Need the Right Envelope

## Concept

hx-encoding='multipart/form-data' makes a form send file inputs properly; without it, htmx URL-encodes the form and the file never really travels.

## Task

Build an avatar upload form with a file input named 'avatar' that POSTs to /profile/avatar with multipart encoding and shows the returned avatar fragment. Then remove the encoding attribute, retry, and inspect what the server actually received — the caveat is the lesson.

## Starter

```html
<form hx-post='/profile/avatar' hx-target='#avatar-box'>
<input type='file' name='avatar' accept='image/*'>
<button>Upload avatar</button></form>
<div id='avatar-box'>No avatar yet.</div>
```

## Hints

- The encoding attribute belongs on the form element that carries hx-post.
- A file input without a name attribute uploads nothing, encoding or not.
- Progress bars for uploads need the separate htmx upload-progress event; this exercise is about getting the file there at all.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


