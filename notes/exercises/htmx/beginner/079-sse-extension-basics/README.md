
# 079 — Server-Sent Whispers

## Concept

The sse extension connects an element to a server-sent events stream with hx-ext='sse' and sse-connect, and child elements with sse-swap update whenever a named event arrives — push instead of polling.

## Task

Build a live announcements panel that connects to /announcements/stream and swaps in each 'announcement' event's HTML as it arrives, replacing the polling approach from earlier. Your markup declares the connection and the swap; the server holds the megaphone.

## Starter

```html
<div>
<h3>Announcements</h3>
<div>Waiting for the next announcement…</div></div>
```

## Hints

- Two attributes cooperate: one on the container opens the stream, one on the inner element names the event to swap on.
- The extension must be loaded and enabled with hx-ext before the sse attributes mean anything.
- Contrast honestly with polling: SSE pushes when there is news; polling asks on a schedule whether there is any.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


