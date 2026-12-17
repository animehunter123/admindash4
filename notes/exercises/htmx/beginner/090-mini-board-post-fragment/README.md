
# 090 — Mini-Project: Board Post Composer

## Concept

A message-board composer POSTs a new post and prepends the returned post fragment to the board with afterbegin, newest first, mirroring how admindash-style boards feel instant.

## Task

Mini-project: build a message board top section — a composer form (title plus body) that POSTs to /board/posts and inserts the new post at the top of the board list, clearing the composer afterwards. The board below starts with two server-rendered posts.

## Starter

```html
<form hx-post='/board/posts'><input name='title' placeholder='Title'>
<textarea name='body' placeholder='Say something wise…'></textarea>
<button>Post</button></form>
<div id='board'><article>Older post</article></div>
```

## Hints

- Newest-first means the prepend swap, not the append one — pick by reading your swap menu from the early exercises.
- Both fields travel automatically because they are named controls inside the posting form.
- A busy state on the Post button prevents the double-post that every board eventually suffers.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


