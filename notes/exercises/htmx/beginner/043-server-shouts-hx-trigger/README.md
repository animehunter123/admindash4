
# 043 — The Server Shouts an Event

## Concept

The HX-Trigger response header tells the browser to fire a named client-side event after the swap, letting the server notify unrelated parts of the page.

## Task

Build a page where saving a note (POST /notes/save) makes the server answer with an HX-Trigger: noteSaved header, and a separate 'Recent activity' widget listens for that event and refreshes itself from /activity. Wire the listening side: which attribute lets an element react to an event that happens elsewhere?

## Starter

```html
<form hx-post='/notes/save' hx-target='#save-msg'><input name='text'><button>Save note</button></form>
<div id='save-msg'></div>
<div hx-get='/activity'>Activity loads here.</div>
```

## Hints

- Server-sent trigger events land on the body, so listeners usually subscribe with a from: modifier — recall the trigger modifiers.
- The header name and value are set by the server; your HTML only needs the listener wired correctly.
- This decouples the saver from the refresher: neither element's markup mentions the other.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


