
# 070 — Toast, Delivered Sideways

## Concept

A dedicated toast region updated via hx-swap-oob lets any action's response pop a notification without that action's main target being involved.

## Task

Build a page with a toast stack region in the corner and two unrelated action buttons — 'Save draft' POSTing to /drafts and 'Invite user' POSTing to /invites — whose responses each also drop a toast into the stack. Lay out the region and reason about whether toasts should append or replace.

## Starter

```html
<div id='toasts'></div>
<button hx-post='/drafts' hx-target='#draft-status'>Save draft</button>
<span id='draft-status'></span>
<button hx-post='/invites' hx-target='#invite-status'>Invite user</button>
<span id='invite-status'></span>
```

## Hints

- OOB swaps support swap modes too — appending toasts and replacing a badge are different mode choices on the OOB attribute.
- Dismissing toasts later is a job for a small hx-on timer or a close button with a delete swap.
- One shared toast region is the pattern; per-button notification areas do not scale past two buttons.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


