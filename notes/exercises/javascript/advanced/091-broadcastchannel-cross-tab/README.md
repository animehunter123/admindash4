
# 091 — BroadcastChannel Cross-Tab Sync

## Concept

BroadcastChannel posts messages to other same-origin contexts (tabs) but never back to the sender.

## Task

Sync a theme toggle across tabs: posting 'theme:dark' updates every OTHER open tab's page, while the sending tab updates itself directly. Handle the message event, ignore malformed messages, and close the channel on pagehide.

## Starter

```javascript
const channel = new BroadcastChannel('app-theme');
// TODO: postMessage on toggle; channel.onmessage applies theme
// TODO: pagehide -> channel.close()
```

## Hints

- No echo to self is a feature: update your own UI in the send path, not the receive path.
- Messages are structured-cloned — send a small object like { type: 'theme', value: 'dark' }.
- Test with two tabs of the same page; a single tab can only prove the send half.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


